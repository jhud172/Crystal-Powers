package com.crystalpower.website.service;

import org.springframework.web.util.HtmlUtils;

import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.UUID;

/** Content for account and support messages sent through the shared email layout. */
final class EmailContent {
    private static final DateTimeFormatter EXPIRY =
            DateTimeFormatter.ofPattern("d MMMM uuuu 'at' HH:mm 'UTC'", Locale.UK).withZone(ZoneOffset.UTC);

    private EmailContent() {}

    static String signInCode(String code) {
        String grouped = code.replaceFirst("([0-9]{3})([0-9]{3})([0-9]{3})", "$1-$2-$3");
        return """
                <h1>Your sign-in code</h1>
                <p>Use this code to sign in to your Crystal Powers account in the Crystal Docks app or on the website. It expires in 10 minutes and can be used once.</p>
                <p class="cp-code"><strong>%s</strong></p>
                <p class="cp-note">Keep this code private. If you did not request it, you can ignore this email.</p>
                """.formatted(escape(grouped));
    }

    static String ownerReset(String link) {
        return """
                <h1>Reset your owner account password</h1>
                <p>Use the link below to reset the password for your Crystal Powers owner account.</p>
                %s
                <p>You’ll need your authenticator or an unused recovery code. The link expires in 15 minutes and can be used once.</p>
                <p class="cp-note">If you didn’t request this, ignore this email. Your password stays the same unless you complete the reset.</p>
                """.formatted(action(link, "Reset your password"));
    }

    static String invitation(String name, String workspace, String link, Instant expires) {
        return """
                <h1>Activate your %s account</h1>
                <p>Hello %s,</p>
                <p>You’ve been invited to the Crystal Powers %s workspace. Open your private link to choose a password.</p>
                %s
                <p>Your invitation expires on <strong>%s</strong>.</p>
                <p class="cp-note">Keep this link private. If you weren’t expecting the invitation, contact the person who invited you using details you already trust.</p>
                """.formatted(escape(workspace), escape(name), escape(workspace),
                action(link, "Activate your account"), EXPIRY.format(expires));
    }

    static String supportReply(String name, String text, UUID reference, boolean canReply) {
        return """
                <h1>Support update</h1>
                <p>Hello %s,</p>
                <div class="cp-reply">%s</div>
                <p class="cp-note">%s</p>
                %s
                """.formatted(escape(name), escape(text).replace("\r\n", "\n").replace("\r", "\n").replace("\n", "<br>"),
                canReply ? "Reply to this email if you need more help." : "Use the support link below if you need more help.", requestReference(reference));
    }

    static String requestReference(UUID reference) {
        return "<p class=\"cp-reference\"><strong>Request reference</strong><br><span>" + reference + "</span></p>";
    }

    private static String action(String link, String label) {
        return "<p class=\"cp-actions\"><a class=\"cp-action\" href=\"" + escape(link)
                + "\" style=\"display:inline-block;padding:10px 16px;border-radius:18px;background-color:#422579;color:#ffffff;text-decoration:none;font-weight:bold;\">"
                + escape(label) + "</a></p>";
    }

    private static String escape(String value) {
        return HtmlUtils.htmlEscape(value);
    }
}
