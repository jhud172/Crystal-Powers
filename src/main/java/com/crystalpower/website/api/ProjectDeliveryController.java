package com.crystalpower.website.api;

import com.crystalpower.website.security.AttemptLimiter;
import com.crystalpower.website.service.ProjectDeliveryService;
import com.crystalpower.website.service.ProjectDeliveryService.Command;
import com.crystalpower.website.service.ProjectDeliveryService.View;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
public class ProjectDeliveryController {
    private static final String TEAM = "/api/team/support/requests/{id}/delivery";
    private static final String CLIENT = "/api/client/projects/{id}/delivery";
    private final ProjectDeliveryService service;
    private final AttemptLimiter limiter;

    public ProjectDeliveryController(ProjectDeliveryService service, AttemptLimiter limiter) {
        this.service = service;
        this.limiter = limiter;
    }

    @GetMapping(TEAM)
    public View team(Authentication auth, @PathVariable UUID id) {
        return service.team(auth, id, null);
    }

    @PostMapping(TEAM)
    public View share(Authentication auth, @PathVariable UUID id, @Valid @RequestBody Command command) {
        return service.team(auth, id, command);
    }

    @GetMapping(CLIENT)
    public View client(Authentication auth, @PathVariable UUID id) {
        return service.client(auth, id, null);
    }

    @PostMapping(CLIENT)
    public View decide(Authentication auth, @PathVariable UUID id, @Valid @RequestBody Command command,
                       HttpServletRequest request) {
        limiter.check("client-delivery:" + request.getRemoteAddr(), 60, 60);
        return service.client(auth, id, command);
    }
}
