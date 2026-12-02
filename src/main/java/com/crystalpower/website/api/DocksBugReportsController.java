package com.crystalpower.website.api;

import com.crystalpower.website.service.DocksBugReports;
import com.crystalpower.website.service.DocksEmailSignIn;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.util.Map;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

@RestController
@ConditionalOnProperty(name = "app.docks.bug-reports-enabled", havingValue = "true")
public class DocksBugReportsController {
    private final DocksEmailSignIn signIn;
    private final DocksBugReports reports;

    public DocksBugReportsController(DocksEmailSignIn signIn, DocksBugReports reports) {
        this.signIn = signIn;
        this.reports = reports;
    }

    @PostMapping(path = "/api/docks/bug-reports", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Object> receive(
            @RequestHeader(name = HttpHeaders.AUTHORIZATION, required = false) String token, HttpServletRequest request) {
        var account = signIn.account(token);
        if (account.isEmpty()) return response(401, Map.of("message", "Sign in to send a bug report."));
        final DocksBugReports.Payload payload;
        try {
            byte[] bytes = request.getInputStream().readNBytes(DocksBugReports.MAX_BYTES + 1);
            if (bytes.length > DocksBugReports.MAX_BYTES)
                return response(413, Map.of("message", "The bug report is too long."));
            payload = reports.parse(bytes);
        } catch (IOException invalid) {
            return response(400, Map.of("message", "The bug report could not be read."));
        }

        var result = reports.receive(account.get(), payload);
        if (result.status() == 429)
            return ResponseEntity.status(429).header(HttpHeaders.RETRY_AFTER, "3600")
                    .cacheControl(CacheControl.noStore()).body(Map.of("message", "The report limit was reached. Try again later."));
        return result.receipt() == null
                ? response(result.status(), Map.of("message", "The bug report could not be accepted."))
                : response(result.status(), result.receipt());
    }

    private static ResponseEntity<Object> response(int status, Object body) {
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore()).body(body);
    }
}
