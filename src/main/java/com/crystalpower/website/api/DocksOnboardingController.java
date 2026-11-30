package com.crystalpower.website.api;

import com.crystalpower.website.repository.DocksOnboardingRepository;
import com.crystalpower.website.repository.DocksOnboardingRepository.Answers;
import com.crystalpower.website.service.DocksEmailSignIn;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.Map;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/docks/onboarding")
public class DocksOnboardingController {
    private final DocksEmailSignIn auth;
    private final DocksOnboardingRepository onboarding;

    public DocksOnboardingController(DocksEmailSignIn auth, DocksOnboardingRepository onboarding) {
        this.auth = auth;
        this.onboarding = onboarding;
    }

    public record Update(@NotNull @Min(0) Long revision, @Size(max = 80) String role,
            @Size(max = 100) String customRole, @Size(max = 80) String focus, @Size(max = 160) String customFocus) {}

    @GetMapping
    public ResponseEntity<Object> read(@RequestHeader(name = "Authorization", required = false) String token) {
        return auth.account(token).map(account -> response(200, onboarding.read(account)))
                .orElseGet(DocksOnboardingController::unauthorised);
    }

    @PutMapping
    public ResponseEntity<Object> save(@RequestHeader(name = "Authorization", required = false) String token,
            @Valid @RequestBody Update update) {
        return auth.account(token).map(account -> {
            String customRole = "Something else".equals(update.role()) ? cleaned(update.customRole()) : null;
            String customFocus = "Something else".equals(update.focus()) ? cleaned(update.customFocus()) : null;
            String role = choice(update.role(), customRole);
            String focus = choice(update.focus(), customFocus);
            var answers = new Answers(role, customRole, focus, customFocus);
            return onboarding.save(account, update.revision(), answers)
                    .map(state -> response(200, state))
                    .orElseGet(() -> response(409, Map.of("message", "These answers have changed on another device.")));
        }).orElseGet(DocksOnboardingController::unauthorised);
    }

    private static String cleaned(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }

    private static String choice(String option, String custom) {
        String value = cleaned(option);
        if ("Leave unanswered".equals(value) || "Skip for now".equals(value)
                || ("Something else".equals(value) && custom == null)) return null;
        return value;
    }

    private static ResponseEntity<Object> unauthorised() {
        return response(401, Map.of("message", "Sign in to Crystal Docks."));
    }

    private static ResponseEntity<Object> response(int status, Object body) {
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore()).body(body);
    }
}
