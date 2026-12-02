package com.crystalpower.website.service;

import org.springframework.core.io.ClassPathResource;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;

/** Applies the recipient-controlled email theme to every application message. */
final class EmailLayout {
    private static final String TEMPLATE = loadTemplate();

    private EmailLayout() {}

    static String render(String bodyHtml, EmailTransport.Product product) {
        String support = product == EmailTransport.Product.DOCKS ? "/docks/support" : "/support";
        String footer = link(support, "Get support") + link("/privacy", "Privacy notice");
        if (product == EmailTransport.Product.DOCKS) {
            footer += link("/projects/docks/terms", "Docks terms");
        }
        return TEMPLATE.replace("<!-- email brand -->", product == EmailTransport.Product.DOCKS ? "Crystal Docks" : "Crystal Powers")
                .replace("<!-- email footer links -->", footer)
                .replace("<!-- message body -->", bodyHtml);
    }

    private static String link(String path, String label) {
        return "<a style=\"display:inline-block;margin:0 14px 2px 0;white-space:nowrap;\" href=\"https://crystal-powers.com"
                + path + "\">" + label + "</a>";
    }

    private static String loadTemplate() {
        try {
            return new ClassPathResource("email/layout.html").getContentAsString(StandardCharsets.UTF_8);
        } catch (IOException failure) {
            throw new UncheckedIOException("Could not load the email layout", failure);
        }
    }
}
