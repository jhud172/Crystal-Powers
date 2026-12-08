package com.crystalpower.website.api;

import com.crystalpower.website.security.AttemptLimiter;
import com.crystalpower.website.service.ClientSignupService;
import com.crystalpower.website.service.EnquiryTraceStaging;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.Map;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/client/auth/signup")
public class ClientSignupController {
    public record Request(@NotBlank @Email @Size(max=254) String email, @NotBlank @Size(max=170) String name) {}
    public record Verification(@NotBlank @Pattern(regexp="[A-Za-z0-9_-]{43}") String token,
                               @NotBlank @Size(min=12,max=72) String password) {}

    private final ClientSignupService signup;
    private final AttemptLimiter limiter;
    private final EnquiryTraceStaging staging;

    public ClientSignupController(ClientSignupService signup, AttemptLimiter limiter, EnquiryTraceStaging staging) {
        this.signup = signup;
        this.limiter = limiter;
        this.staging = staging;
    }

    @GetMapping public Object availability() { return Map.of("enabled", staging.enabled()); }

    @PostMapping
    public Object request(@Valid @RequestBody Request body, HttpServletRequest request) {
        limiter.check("signup:"+request.getRemoteAddr(), 5, 900);
        try { signup.request(body.email(), body.name()); }
        catch (DuplicateKeyException pending) { return Map.of("accepted", true); }
        return Map.of("accepted", true);
    }

    @PostMapping("/verify")
    public Object verify(@Valid @RequestBody Verification body, HttpServletRequest request) {
        limiter.check("signup-verify:"+request.getRemoteAddr(), 10, 900);
        try { signup.verify(body.token(), body.password()); }
        catch (DuplicateKeyException existing) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "This verification link is no longer available.");
        }
        return Map.of("success", true);
    }
}
