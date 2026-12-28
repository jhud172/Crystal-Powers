package com.crystalpower.website.api;

import com.crystalpower.website.service.ProjectQuoteService;
import com.crystalpower.website.service.ProjectQuoteService.*;
import java.util.UUID;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
public class ProjectQuoteController {
    private static final String TEAM = "/api/team/support/requests/{request}/quotes";
    private static final String CLIENT = "/api/client/projects/{request}/quotes";
    private final ProjectQuoteService quotes;

    public ProjectQuoteController(ProjectQuoteService quotes) { this.quotes = quotes; }

    @GetMapping(TEAM)
    public TeamPage team(Authentication auth, @PathVariable UUID request) {
        return quotes.team(auth, request);
    }

    @PostMapping(TEAM)
    public TeamPage save(Authentication auth, @PathVariable UUID request, @RequestBody Save input) {
        return quotes.save(auth, request, input);
    }

    @PostMapping(TEAM + "/{id}/publish")
    public TeamPage publish(Authentication auth, @PathVariable UUID request, @PathVariable UUID id, @RequestBody Review input) {
        return quotes.review(auth, request, id, input, Action.PUBLISH);
    }

    @PostMapping(TEAM + "/{id}/withdraw")
    public TeamPage withdraw(Authentication auth, @PathVariable UUID request, @PathVariable UUID id, @RequestBody Review input) {
        return quotes.review(auth, request, id, input, Action.WITHDRAW);
    }

    @PostMapping(TEAM + "/{id}/invoice")
    public TeamPage invoice(Authentication auth, @PathVariable UUID request, @PathVariable UUID id, @RequestBody Review input) {
        return quotes.review(auth, request, id, input, Action.INVOICE);
    }

    @GetMapping(CLIENT)
    public ClientPage client(Authentication auth, @PathVariable UUID request) {
        return quotes.client(auth, request);
    }

    @PostMapping(CLIENT + "/{id}/decision")
    public ClientPage decide(Authentication auth, @PathVariable UUID request, @PathVariable UUID id, @RequestBody Decision input) {
        return quotes.decide(auth, request, id, input);
    }
}
