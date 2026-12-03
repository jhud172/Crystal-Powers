package com.crystalpower.website.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.List;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class ExternalTransportTests {
    private final HttpClient http = mock(HttpClient.class);
    private final EmailTransport.Message message = new EmailTransport.Message("owner@example.invalid", "visitor@example.invalid", "Project enquiry", "<p>Synthetic message</p>", List.of());

    @SuppressWarnings("unchecked")
    private void response(int status, byte[] body) throws Exception {
        HttpResponse<java.io.InputStream> response = mock(HttpResponse.class);
        when(response.statusCode()).thenReturn(status);
        when(response.body()).thenAnswer(call -> new ByteArrayInputStream(body));
        when(http.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class))).thenReturn(response);
    }
    private EmailTransport email() { return new EmailTransport(null, new ObjectMapper(), "resend", "synthetic-key", "studio@example.invalid", http); }

    @Test
    void emailRequiresProviderAcknowledgementAndNeverExposesFailureBody() throws Exception {
        response(200, "{\"id\":\"synthetic-message\"}".getBytes());
        email().send(message);
        var request = ArgumentCaptor.forClass(HttpRequest.class);
        verify(http).send(request.capture(), any(HttpResponse.BodyHandler.class));
        assertThat(request.getValue().uri().toString()).isEqualTo("https://api.resend.com/emails");
        assertThat(request.getValue().headers().firstValue("Idempotency-Key")).isPresent();

        var payload = new java.io.ByteArrayOutputStream();
        var complete = new java.util.concurrent.CompletableFuture<byte[]>();
        request.getValue().bodyPublisher().orElseThrow().subscribe(new java.util.concurrent.Flow.Subscriber<>() {
            @Override public void onSubscribe(java.util.concurrent.Flow.Subscription subscription) {
                subscription.request(Long.MAX_VALUE);
            }
            @Override public void onNext(java.nio.ByteBuffer buffer) {
                byte[] bytes = new byte[buffer.remaining()];
                buffer.get(bytes);
                payload.writeBytes(bytes);
            }
            @Override public void onError(Throwable failure) { complete.completeExceptionally(failure); }
            @Override public void onComplete() { complete.complete(payload.toByteArray()); }
        });
        var submitted = new ObjectMapper().readTree(complete.get(2, java.util.concurrent.TimeUnit.SECONDS));
        assertThat(submitted.path("html").asText()).isEqualTo(EmailLayout.render(message.html(), message.product()))
                .contains("prefers-color-scheme: dark", "color-scheme\" content=\"light dark", message.html(),
                        "crystal-powers-emblem.png", "/privacy", "James Hudson, trading as Crystal Powers")
                .doesNotContain("/projects/docks/terms");
        for (int status : new int[]{401, 429, 500, 302}) {
            response(status, "private provider diagnostic synthetic-key".getBytes());
            assertThatThrownBy(() -> email().send(message)).isInstanceOf(EmailTransport.DeliveryException.class).hasMessageNotContaining("synthetic-key");
        }
        response(200, "{}".getBytes());
        assertThatThrownBy(() -> email().send(message)).isInstanceOf(EmailTransport.DeliveryException.class);
    }

    @Test
    void emailTimeoutAndDisabledProviderCannotReportSuccess() throws Exception {
        when(http.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class))).thenThrow(new IOException("synthetic network outage"));
        assertThatThrownBy(() -> email().send(message)).isInstanceOf(EmailTransport.DeliveryException.class);
        assertThatThrownBy(() -> new EmailTransport(null, new ObjectMapper(), "disabled", "", "studio@example.invalid", http).send(message)).isInstanceOf(EmailTransport.DeliveryException.class);
        reset(http);
        var unsafe = new EmailTransport.Message(message.to(), message.replyTo(), "Header\r\nBcc: stranger@example.invalid", message.html(), List.of());
        assertThatThrownBy(() -> email().send(unsafe)).isInstanceOf(EmailTransport.DeliveryException.class);
        verifyNoInteractions(http);
    }

    @Test
    void pilotSignInUsesDedicatedResendCredentialsWithoutEnablingSharedMail() throws Exception {
        var shared = new EmailTransport(null, new ObjectMapper(), "disabled", "", "", http);
        assertThat(email().forDocksPilot("", "").configured()).isFalse();
        assertThat(shared.forDocksPilot("synthetic-pilot", "").configured()).isFalse();
        assertThat(shared.forDocksPilot("", "pilot@example.invalid").configured()).isFalse();
        assertThat(shared.configured()).isFalse();

        var pilot = shared.forDocksPilot("synthetic-pilot", "pilot@example.invalid");
        assertThat(pilot.configured()).isTrue();
        response(200, "{\"id\":\"synthetic-pilot-receipt\"}".getBytes());
        pilot.send(message);
        var request = ArgumentCaptor.forClass(HttpRequest.class);
        verify(http).send(request.capture(), any(HttpResponse.BodyHandler.class));
        assertThat(request.getValue().headers().firstValue("Authorization")).contains("Bearer synthetic-pilot");
        assertThat(shared.configured()).isFalse();
    }

    @Test
    void pilotSignInAcceptsOnlyLoopbackSmtpForLocalFixtures() {
        var smtp = new org.springframework.mail.javamail.JavaMailSenderImpl();
        var shared = new EmailTransport(smtp, new ObjectMapper(), "smtp", "", "studio@example.invalid", http);
        smtp.setHost("relay.example.invalid");
        assertThat(shared.forDocksPilot("", "").configured()).isFalse();
        for (String loopback : List.of("127.0.0.1", "::1")) {
            smtp.setHost(loopback);
            assertThat(shared.forDocksPilot("", "")).isSameAs(shared);
        }
        verifyNoInteractions(http);
    }

    @Test
    void smtpAddsBrandNameAndPreservesReplyToAndConfiguredSenderNames() throws Exception {
        var smtp = mock(org.springframework.mail.javamail.JavaMailSender.class);
        for (String from : List.of("studio@example.invalid", "Crystal Powers Support <studio@example.invalid>")) {
            var mime = new jakarta.mail.internet.MimeMessage((jakarta.mail.Session) null);
            when(smtp.createMimeMessage()).thenReturn(mime);
            new EmailTransport(smtp, new ObjectMapper(), "smtp", "", from, http).send(message);
            var sender = (jakarta.mail.internet.InternetAddress) mime.getFrom()[0];
            assertThat(sender.getAddress()).isEqualTo("studio@example.invalid");
            assertThat(sender.getPersonal()).isEqualTo(from.contains("<") ? "Crystal Powers Support" : "Crystal Powers");
            assertThat(mime.getReplyTo()[0].toString()).isEqualTo(message.replyTo());

            var mixed = (jakarta.mail.Multipart) mime.getContent();
            var related = (jakarta.mail.Multipart) mixed.getBodyPart(0).getContent();
            assertThat(related.getBodyPart(0).getContent().toString())
                    .isEqualTo(EmailLayout.render(message.html(), message.product()));
            verify(smtp).send(mime);
        }
        verifyNoInteractions(http);
    }

    @Test
    void capturesApprovedAttachmentFollowUpAsRealMime() throws Exception {
        var smtp = mock(org.springframework.mail.javamail.JavaMailSender.class);
        var mime = new jakarta.mail.internet.MimeMessage((jakarta.mail.Session) null);
        when(smtp.createMimeMessage()).thenReturn(mime);
        var transport = new EmailTransport(smtp, new ObjectMapper(), "smtp", "", "studio@example.invalid", http);
        var enquiry = new InquiryEmailService(transport, "fallback@example.invalid", "support@example.invalid", "", "");
        var image = new java.awt.image.BufferedImage(360, 200, java.awt.image.BufferedImage.TYPE_INT_RGB);
        var graphics = image.createGraphics();
        try {
            graphics.setColor(new java.awt.Color(31, 23, 49));
            graphics.fillRect(0, 0, 360, 200);
            graphics.setColor(new java.awt.Color(190, 155, 248));
            graphics.fillRoundRect(22, 23, 316, 154, 20, 20);
            graphics.setColor(new java.awt.Color(45, 29, 72));
            graphics.drawString("Crystal Docks sample attachment", 46, 66);
            graphics.drawString("Local test data", 46, 92);
        } finally {
            graphics.dispose();
        }
        var png = new java.io.ByteArrayOutputStream();
        var jpeg = new java.io.ByteArrayOutputStream();
        assertThat(javax.imageio.ImageIO.write(image, "png", png)).isTrue();
        assertThat(javax.imageio.ImageIO.write(image, "jpeg", jpeg)).isTrue();
        var files = List.of(
                new EmailTransport.Attachment("device-overview.png", "image/png", png.toByteArray()),
                new EmailTransport.Attachment("check-details.jpg", "image/jpeg", jpeg.toByteArray()));
        var request = java.util.UUID.fromString("00000000-0000-4000-8000-000000000042");
        enquiry.sendApprovedAttachments(new SupportRequestService.AttachmentEmail(java.util.UUID.randomUUID(),
                request, "support", EmailTransport.Product.DOCKS, files, "CLAIMED"));
        verify(smtp).send(mime);
        assertThat(mime.getAllRecipients()[0].toString()).isEqualTo("support@example.invalid");
        var multipart = (jakarta.mail.Multipart) mime.getContent();
        assertThat(multipart.getCount()).isEqualTo(3);
        for (int i = 0; i < files.size(); i++) {
            var part = multipart.getBodyPart(i + 1);
            assertThat(part.getDisposition()).isEqualTo(jakarta.mail.Part.ATTACHMENT);
            assertThat(part.getFileName()).isEqualTo(files.get(i).filename());
            try (var bytes = part.getInputStream()) {
                assertThat(bytes.readAllBytes()).isEqualTo(files.get(i).content());
            }
        }
        var path = java.nio.file.Path.of("build", "reports", "approved-support-attachments.eml");
        java.nio.file.Files.createDirectories(path.getParent());
        try (var eml = java.nio.file.Files.newOutputStream(path)) {
            mime.writeTo(eml);
        }
        verifyNoInteractions(http);
    }

    @Test
    void privateStorageUsesAuthenticatedEndpointAndRejectsOversizedOrFailedResponses() throws Exception {
        var storage = new MediaStorage("supabase", "build/test-media", "https://synthetic.supabase.co", "synthetic-key", "project-media", http);
        String key = "11111111-1111-1111-1111-111111111111.jpg";
        response(200, new byte[]{1, 2, 3});
        assertThat(storage.read(key)).containsExactly(1, 2, 3);
        var request = ArgumentCaptor.forClass(HttpRequest.class);
        verify(http).send(request.capture(), any(HttpResponse.BodyHandler.class));
        assertThat(request.getValue().uri().getPath()).isEqualTo("/storage/v1/object/authenticated/project-media/" + key);
        response(200, new byte[5_000_001]);
        assertThatThrownBy(() -> storage.read(key)).isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
        response(503, "private diagnostic".getBytes());
        assertThatThrownBy(() -> storage.read(key)).hasMessageNotContaining("private diagnostic");
        assertThatThrownBy(() -> storage.read("../../secret")).isInstanceOf(IllegalArgumentException.class);
    }
}
