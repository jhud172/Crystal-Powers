package com.crystalpower.website.service;

import com.crystalpower.website.repository.ClientRepository;
import com.crystalpower.website.repository.ProjectDeliveryRepository;
import com.crystalpower.website.repository.ProjectDeliveryRepository.Action;
import com.crystalpower.website.repository.ProjectDeliveryRepository.Change;
import com.crystalpower.website.repository.SupportRepository;
import com.crystalpower.website.repository.TeamIdentityRepository;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import static com.crystalpower.website.security.TeamPermission.*;

@Service
public class ProjectDeliveryService {
    // Revision numbers are decimal strings on input to reject fractional, truncated identifiers.
    public record Command(@NotNull UUID submissionKey, @NotNull @Size(max=48) String actorScope,
                          @NotNull UUID clientId, @NotNull @Pattern(regexp="0|[1-9][0-9]{0,8}") String expectedRevision,
                          @NotNull Action action, @Pattern(regexp="[1-9][0-9]{0,8}") String target,
                          @Size(max=120) String title, @Size(max=2000) String body, @Size(max=1000) String previewUrl,
                          @Size(max=11) String price, @Size(max=5) String days) {}

    public record Item(int revision, Change change, OffsetDateTime createdAt) {}
    public record View(String actorScope, UUID clientId, boolean active, List<Item> entries) {}

    private final TeamAccessService access;
    private final TeamIdentityRepository teams;
    private final SupportRepository requests;
    private final ClientRepository clients;
    private final ClientPortalService portal;
    private final ProjectDeliveryRepository deliveries;

    public ProjectDeliveryService(TeamAccessService access, TeamIdentityRepository teams, SupportRepository requests,
                                  ClientRepository clients, ClientPortalService portal, ProjectDeliveryRepository deliveries) {
        this.access = access;
        this.teams = teams;
        this.requests = requests;
        this.clients = clients;
        this.portal = portal;
        this.deliveries = deliveries;
    }

    @Transactional
    public View team(Authentication auth, UUID request, Command command) {
        var actor = access.resolve(auth);
        actor.require(READ_SUPPORT);
        teams.lockWorkspace(actor.workspaceId());
        actor = access.resolveLocked(auth);
        actor.require(READ_SUPPORT);
        if (command != null) {
            switch (command.action()) {
                case SHARE, REVISE, ACK_AFTERCARE -> actor.require(REPLY_SUPPORT);
                case ADD_STEP, COMPLETE_STEP, REOPEN_STEP -> actor.require(UPDATE_TRACKING);
                case OFFER_CHANGE, WITHDRAW_CHANGE -> {
                    actor.require(REPLY_SUPPORT);
                    actor.require(MANAGE_BILLING);
                }
                default -> throw forbidden();
            }
        }
        requests.request(actor.workspaceId(), request, true).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "This project is unavailable."));
        String scope = actor.memberId() == null ? "OWNER:" + actor.ownerId() : "TEAM:" + actor.memberId();
        var linked = clients.linked(actor.workspaceId(), request);
        if (linked.isEmpty()) {
            if (command != null) throw conflict();
            return new View(scope, null, false, List.of());
        }
        var client = clients.account(linked.get().id(), true).orElseThrow(ProjectDeliveryService::conflict);
        return review(request, client.id(), scope, client.state().equals("ACTIVE"), actor, command);
    }

    @Transactional
    public View client(Authentication auth, UUID request, Command command) {
        // Resolves live client credentials, locks the linked request, then rechecks the account.
        UUID client = portal.requireProject(auth, request).clientId();
        if (command != null) {
            switch (command.action()) {
                case FEEDBACK, APPROVE, REQUEST_CHANGE, ACCEPT_CHANGE, DECLINE_CHANGE, RECEIVE_STEP, ASK_AFTERCARE -> {}
                default -> throw forbidden();
            }
        }
        return review(request, client, "CLIENT:" + client, true, null, command);
    }

    // Both entry points hold the support_request lock until commit. The same key and exact
    // command can safely be replayed after a lost response, even after a later decision.
    private View review(UUID request, UUID client, String scope, boolean active, TeamAccessService.Actor staff, Command input) {
        boolean pricing = staff == null || staff.permissions().contains(MANAGE_BILLING);
        var entries = deliveries.history(request, client);
        if (input != null) {
            if (!scope.equals(input.actorScope()) || !client.equals(input.clientId())) throw forbidden();
            if (!active) throw conflict();
            Change change = ProjectDeliveryRules.clean(input);
            var existing = entries.stream().filter(e -> e.key().equals(input.submissionKey())).findFirst();
            int base = Integer.parseInt(input.expectedRevision());
            if (existing.isPresent()) {
                var saved = existing.get();
                if (saved.revision() != base + 1 || !saved.actor().equals(scope) || !saved.change().equals(change))
                    throw conflict();
            } else {
                if (base != entries.size()) throw conflict();
                ProjectDeliveryRules.validate(entries, change);
                deliveries.append(request, client, base + 1, input.submissionKey(), scope, change);
                requests.event(request, staff == null ? null : staff.ownerId(), staff == null ? null : staff.memberId(),
                        "DELIVERY_" + change.action(), marker(change.action()), true);
                entries = deliveries.history(request, client);
            }
        }
        return new View(scope, client, active, entries.stream().map(entry -> {
            Change change = entry.change();
            if (!pricing && (change.action() == Action.OFFER_CHANGE || change.action() == Action.WITHDRAW_CHANGE))
                change = new Change(change.action(), change.target(), null, null, null, null, null);
            return new Item(entry.revision(), change, entry.createdAt());
        }).toList());
    }

    // Existing project history shows the next action without copying prices or messages
    // into another feed. The full record remains scoped to the original client.
    private static String marker(Action action) {
        return switch (action) {
            case SHARE -> "A deliverable is ready for review.";
            case REVISE -> "A revised version is ready for review.";
            case FEEDBACK -> "The client left feedback on a deliverable.";
            case APPROVE -> "The client approved a deliverable version.";
            case REQUEST_CHANGE -> "The client requested a change. Price and timing need review.";
            case OFFER_CHANGE -> "A proposed change is ready for the client to review.";
            case ACCEPT_CHANGE -> "The client accepted a proposed change.";
            case DECLINE_CHANGE -> "The client declined a proposed change.";
            case WITHDRAW_CHANGE -> "The team explained why a change could not proceed.";
            case ADD_STEP -> "The team added a handover item.";
            case COMPLETE_STEP -> "A handover item is ready for the client to confirm.";
            case RECEIVE_STEP -> "The client confirmed receipt of a handover item.";
            case REOPEN_STEP -> "The team reopened a handover item.";
            case ASK_AFTERCARE -> "The client requested a discussion about aftercare.";
            case ACK_AFTERCARE -> "The team replied to an aftercare request.";
        };
    }

    private static ResponseStatusException forbidden() {
        return new ResponseStatusException(HttpStatus.FORBIDDEN, "Your account cannot make this decision.");
    }

    static ResponseStatusException conflict() {
        return new ResponseStatusException(HttpStatus.CONFLICT,
                "This project has changed. Refresh the delivery record and check the latest version.");
    }
}
