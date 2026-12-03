package com.crystalpower.website.api;

import com.crystalpower.website.service.DocksFeaturePolicy;
import java.util.List;
import java.util.Map;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class DocksFeaturePolicyController {
    private static final String CLIENT = "/api/docks/releases/windows-x64/{version}/features";
    private static final String OWNER = "/api/admin/docks/feature-policy/{version}";
    private final DocksFeaturePolicy policies;

    public record Update(Long revision, List<DocksFeaturePolicy.State> features) {}

    public DocksFeaturePolicyController(DocksFeaturePolicy policies) { this.policies = policies; }

    @GetMapping({CLIENT, OWNER})
    public ResponseEntity<?> read(@PathVariable("version") String version) {
        if (!DocksFeaturePolicy.validVersion(version)) return response(400, Map.of("message", "Enter a valid Windows package version."));
        return response(200, policies.read(version));
    }

    @PutMapping(OWNER)
    public ResponseEntity<?> save(@PathVariable("version") String version, @RequestBody Update update) {
        if (!DocksFeaturePolicy.validVersion(version) || update.revision() == null) {
            return response(400, Map.of("message", "Enter a valid Windows package version and revision."));
        }
        try {
            var saved = policies.save(version, update.revision(), update.features());
            return saved.isPresent() ? response(200, saved.get())
                    : response(409, Map.of("message", "This version was changed elsewhere. Reload it before saving."));
        } catch (IllegalArgumentException invalid) {
            return response(400, Map.of("message", invalid.getMessage()));
        }
    }

    private static ResponseEntity<?> response(int status, Object body) {
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore()).body(body);
    }
}
