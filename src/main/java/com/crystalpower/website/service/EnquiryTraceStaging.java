package com.crystalpower.website.service;

import java.net.URI;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

@Component
public class EnquiryTraceStaging {
    private final boolean enabled;
    private final StripeGateway stripe;
    private final String workspace;
    private final String publicUrl;
    private final long pence;
    private final int smtpPort;
    private final int fixturePort;

    public EnquiryTraceStaging(StripeGateway stripe,
            @Value("${app.enquirytrace.staging:false}") boolean enabled,
            @Value("${app.enquirytrace.workspace:}") String workspace,
            @Value("${app.enquirytrace.monthly-pence:0}") long pence,
            @Value("${app.enquirytrace.smtp-port:0}") int smtpPort,
            @Value("${app.enquirytrace.fixture-port:0}") int fixturePort,
            @Value("${app.public-url:}") String publicUrl) {
        this.stripe = stripe;
        this.enabled = enabled;
        this.workspace = workspace;
        this.pence = pence;
        this.smtpPort = smtpPort;
        this.fixturePort = fixturePort;
        this.publicUrl = publicUrl;
    }

    public boolean enabled() { return enabled && !stripe.liveMode() && workspace.matches("[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}"); }

    public UUID workspace() {
        try {
            if (enabled()) return UUID.fromString(workspace);
        } catch (IllegalArgumentException invalid) {
            throw unavailable();
        }
        throw unavailable();
    }

    public Long monthlyPence() {
        return enabled() && pence >= 1 && pence <= 99999999 ? pence : null;
    }

    public int smtpPort() { return port(smtpPort); }
    public int fixturePort() { return port(fixturePort); }

    private int port(int value) {
        workspace();
        if (value < 1024 || value > 65535) throw unavailable();
        return value;
    }

    public String verificationLink(String token) {
        URI uri;
        try { uri = URI.create(publicUrl); }
        catch (IllegalArgumentException invalid) { throw unavailable(); }
        boolean loopback = "127.0.0.1".equals(uri.getHost()) || "localhost".equals(uri.getHost());
        if (uri.getHost()==null || uri.getUserInfo()!=null || uri.getFragment()!=null || uri.getQuery()!=null
                || !uri.getPath().matches("/?") || !("https".equals(uri.getScheme())
                || (loopback && "http".equals(uri.getScheme())))) throw unavailable();
        return uri.resolve("/client/verify-email#token="+token).toASCIIString();
    }

    static ResponseStatusException unavailable() {
        return new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "EnquiryTrace staging is unavailable.");
    }
}
