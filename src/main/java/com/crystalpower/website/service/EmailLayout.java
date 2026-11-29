package com.crystalpower.website.service;

import org.springframework.core.io.ClassPathResource;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;

/** Applies the recipient-controlled email theme to every application message. */
final class EmailLayout {
    private static final String TEMPLATE = loadTemplate();

    private EmailLayout() {}

    static String render(String bodyHtml) {
        return TEMPLATE.replace("<!-- message body -->", bodyHtml);
    }

    private static String loadTemplate() {
        try {
            return new ClassPathResource("email/layout.html").getContentAsString(StandardCharsets.UTF_8);
        } catch (IOException failure) {
            throw new UncheckedIOException("Could not load the email layout", failure);
        }
    }
}
