package com.crystalpower.website.service;

import com.crystalpower.website.repository.ClientRepository;
import com.crystalpower.website.repository.EnquiryTraceRepository;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.Locale;
import org.apache.commons.codec.digest.DigestUtils;
import org.springframework.http.HttpStatus;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ClientSignupService {
    private final EnquiryTraceRepository trace;
    private final ClientRepository clients;
    private final EnquiryTraceStaging staging;
    private final PasswordEncoder passwords;
    private final SecureRandom random = new SecureRandom();

    public ClientSignupService(EnquiryTraceRepository trace, ClientRepository clients,
                               EnquiryTraceStaging staging, PasswordEncoder passwords) {
        this.trace = trace;
        this.clients = clients;
        this.staging = staging;
        this.passwords = passwords;
    }

    @Transactional
    public void request(String address, String name) {
        var workspace = staging.workspace();
        int port = staging.smtpPort();
        trace.workspaceOwner(workspace).orElseThrow(EnquiryTraceStaging::unavailable);
        String email = address.strip().toLowerCase(Locale.ROOT);
        if (!email.matches("[a-z0-9][a-z0-9._+-]{0,63}@example\\.test"))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Use a fixture address ending in @example.test.");
        if (clients.email(email).isPresent()) return;
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        String link = staging.verificationLink(token);
        var now = OffsetDateTime.now(ZoneOffset.UTC);
        trace.expireSignups(now);
        trace.createSignup(DigestUtils.sha256Hex(token), email, name.strip(), workspace, now.plusMinutes(15));
        var mail = new JavaMailSenderImpl();
        mail.setHost("127.0.0.1");
        mail.setPort(port);
        for (String key : java.util.List.of("connectiontimeout","timeout","writetimeout"))
            mail.getJavaMailProperties().setProperty("mail.smtp."+key,"2000");
        var message = new SimpleMailMessage();
        message.setFrom("enquirytrace@example.test");
        message.setTo(email);
        message.setSubject("Verify your Crystal Powers staging account");
        message.setText("Set your password using this private link within 15 minutes.\n\n"+link);
        try { mail.send(message); }
        catch (org.springframework.mail.MailException error) { throw EnquiryTraceStaging.unavailable(); }
    }

    @Transactional
    public void verify(String token, String password) {
        var workspace = staging.workspace();
        if (password.getBytes(StandardCharsets.UTF_8).length > 72)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a password of at most 72 UTF-8 bytes.");
        String hash = DigestUtils.sha256Hex(token);
        var pending = trace.signup(hash).orElseThrow(ClientSignupService::invalid);
        if (!workspace.equals(pending.workspace()) || !pending.expires().isAfter(OffsetDateTime.now(ZoneOffset.UTC))
                || clients.email(pending.email()).isPresent()) throw invalid();
        var account = clients.create(workspace, pending.email(), pending.name());
        clients.password(account.id(), passwords.encode(password));
        trace.consume(hash);
    }

    private static ResponseStatusException invalid() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, "This verification link is invalid or has expired.");
    }
}
