package com.crystalpower.website.service;

import com.crystalpower.website.repository.EnquiryTraceRepository.Site;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** Fixed loopback fixture protocol. No customer URLs, redirects, DNS or real form fields. */
@Component
public class EnquiryTraceProbe {
    private final EnquiryTraceStaging staging;
    private final HttpClient http = HttpClient.newBuilder()
            .proxy(HttpClient.Builder.NO_PROXY)
            .version(HttpClient.Version.HTTP_1_1)
            .followRedirects(HttpClient.Redirect.NEVER)
            .connectTimeout(Duration.ofSeconds(2)).build();

    public EnquiryTraceProbe(EnquiryTraceStaging staging) { this.staging = staging; }

    public boolean provesControl(Site site) {
        return matches(request(site, "/.well-known/enquirytrace").GET().build(),
                "EnquiryTrace-Challenge", site.challenge());
    }

    public boolean delivered(Site site) {
        String nonce = UUID.randomUUID().toString();
        return matches(request(site, "/form-test")
                .header("Content-Type", "application/x-www-form-urlencoded")
                .header("EnquiryTrace-Test", "synthetic")
                .POST(HttpRequest.BodyPublishers.ofString("test_id="+nonce)).build(),
                "EnquiryTrace-Receipt", nonce);
    }

    private HttpRequest.Builder request(Site site, String path) {
        if (!site.fixture().matches("[a-z0-9][a-z0-9-]{0,47}")) throw new IllegalArgumentException("Invalid fixture.");
        return HttpRequest.newBuilder(URI.create("http://127.0.0.1:"+staging.fixturePort()+"/"+site.fixture()+path))
                .timeout(Duration.ofSeconds(3));
    }

    private boolean matches(HttpRequest request, String header, String expected) {
        try {
            var response = http.send(request, HttpResponse.BodyHandlers.ofInputStream());
            // Inspect headers only. Closing the unread stream cancels further body delivery.
            try (var ignored = response.body()) {
                return response.statusCode()==204 && response.headers().allValues(header).equals(java.util.List.of(expected));
            }
        } catch (IOException failure) {
            return false;
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            return false;
        }
    }
}
