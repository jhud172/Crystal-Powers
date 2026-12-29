package com.crystalpower.website.service;

import com.crystalpower.website.repository.ClientRepository;
import com.crystalpower.website.repository.ProjectQuoteRepository;
import com.crystalpower.website.repository.ProjectQuoteRepository.*;
import com.crystalpower.website.repository.SupportRepository;
import com.crystalpower.website.repository.TeamIdentityRepository;
import com.crystalpower.website.security.TeamPermission;
import com.crystalpower.website.service.TeamAccessService.Actor;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional
public class ProjectQuoteService {
    public record Item(String label, String cadence, BigDecimal amountPence) {}
    public record Save(String actorScope, UUID submissionKey, Integer expectedRevision, String expectedState,
                       String scope, String exclusions, String milestones, LocalDate expiresOn, List<Item> lines) {}
    public record Review(String actorScope, Integer revision, UUID clientId, boolean confirmed) {}
    public record Decision(UUID clientId, UUID workspaceId, Integer revision, String decision, String feedback) {}
    public record Recipient(UUID id, String name, String email) {}
    public record TeamPage(String actorScope, UUID requestId, LocalDate today, Recipient recipient, List<Quote> quotes) {}
    public record ClientPage(UUID clientId, UUID workspaceId, UUID requestId, LocalDate today, List<Quote> quotes) {}

    private final ProjectQuoteRepository quotes;
    private final SupportRepository support;
    private final TeamAccessService access;
    private final TeamIdentityRepository teams;
    private final ClientRepository clients;
    private final ClientPortalService portal;
    private final BillingDraftService billing;

    public ProjectQuoteService(ProjectQuoteRepository quotes, SupportRepository support, TeamAccessService access,
                               TeamIdentityRepository teams, ClientRepository clients, ClientPortalService portal,
                               BillingDraftService billing) {
        this.quotes = quotes;
        this.support = support;
        this.access = access;
        this.teams = teams;
        this.clients = clients;
        this.portal = portal;
        this.billing = billing;
    }

    static LocalDate today() { return LocalDate.now(ZoneId.of("Europe/London")); }

    private static String scope(Actor actor) {
        return actor.memberId() == null ? "OWNER:" + actor.ownerId() : "TEAM:" + actor.memberId();
    }

    private static ResponseStatusException invalid(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }

    private static ResponseStatusException changed() {
        return new ResponseStatusException(HttpStatus.CONFLICT, "This quote has changed. Reload the quotes and review the latest version.");
    }

    private static void requireActor(Actor actor, String expected) {
        if (!scope(actor).equals(expected)) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please confirm your account again.");
    }

    private static String text(String value, int max, String name) {
        if (value == null || value.isBlank() || value.length() > max || value.indexOf(0) >= 0)
            throw invalid("Enter " + name + " in up to " + max + " characters.");
        return value.strip();
    }

    private static Terms terms(Save input) {
        if (input.expiresOn() == null || input.expiresOn().getYear() > 9999) throw invalid("Choose a valid expiry date.");
        if (input.lines() == null || input.lines().isEmpty() || input.lines().size() > 20)
            throw invalid("Enter between one and 20 quote items.");
        var lines = new ArrayList<Line>();
        long once = 0, monthly = 0;
        for (var item : input.lines()) {
            if (item == null || !("ONCE".equals(item.cadence()) || "MONTHLY".equals(item.cadence())))
                throw invalid("Choose one-off or monthly for every item.");
            var value = item.amountPence();
            if (value == null || value.scale() > 0 || value.signum() <= 0 || value.compareTo(BigDecimal.valueOf(99999999)) > 0)
                throw invalid("Use whole pence from £0.01 to £999,999.99 for each item.");
            long pence = value.longValueExact();
            lines.add(new Line(text(item.label(), 100, "an item description"), item.cadence(), pence));
            if (item.cadence().equals("MONTHLY")) monthly += pence;
            else once += pence;
        }
        if (once > 99999999 || monthly > 99999999) throw invalid("Keep each total at or below £999,999.99.");
        return new Terms(text(input.scope(), 4000, "the scope"), text(input.exclusions(), 2000, "the exclusions"),
                text(input.milestones(), 2000, "the milestones"), input.expiresOn(), lines, once, monthly);
    }

    // All changes share the existing request lock. Resolve live permissions again after waiting for the workspace.
    private Actor staff(Authentication auth, UUID request) {
        var initial = access.resolve(auth);
        initial.require(TeamPermission.READ_SUPPORT);
        initial.require(TeamPermission.MANAGE_BILLING);
        teams.lockWorkspace(initial.workspaceId());
        var actor = access.resolveLocked(auth);
        actor.require(TeamPermission.READ_SUPPORT);
        actor.require(TeamPermission.MANAGE_BILLING);
        support.request(actor.workspaceId(), request, true)
            .filter(r -> !"support".equalsIgnoreCase(r.intent()))
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "This enquiry is unavailable."));
        return actor;
    }

    private Recipient recipient(Actor actor, UUID request) {
        return clients.linked(actor.workspaceId(), request)
                .flatMap(c -> clients.account(c.id(), true))
                .filter(c -> c.workspaceId().equals(actor.workspaceId()) && "ACTIVE".equals(c.state()))
                .map(c -> new Recipient(c.id(), c.displayName(), c.email())).orElse(null);
    }

    private TeamPage page(Actor actor, UUID request) {
        return new TeamPage(scope(actor), request, today(), recipient(actor, request), quotes.history(actor.workspaceId(), request));
    }

    public TeamPage team(Authentication auth, UUID request) {
        return page(staff(auth, request), request);
    }

    private void record(Actor actor, UUID request, String type, String message, boolean shared) {
        support.event(request, actor == null ? null : actor.ownerId(), actor == null ? null : actor.memberId(),
                "QUOTE_" + type, message, shared);
        quotes.touch(request);
    }

    public TeamPage save(Authentication auth, UUID request, Save input) {
        var actor = staff(auth, request);
        requireActor(actor, input.actorScope());
        if (input.submissionKey() == null || input.expectedRevision() == null || input.expectedState() == null)
            throw invalid("Reload the quote before saving.");
        var terms = terms(input);
        var latest = quotes.latest(actor.workspaceId(), request).orElse(null);
        if (latest != null && latest.key().equals(input.submissionKey())) {
            if (!latest.creator().equals(scope(actor)) || !latest.quote().terms().equals(terms)
                    || latest.quote().revision() != input.expectedRevision() + 1) throw changed();
            return page(actor, request);
        }
        if (quotes.keyUsed(request, input.submissionKey())) throw changed();
        if (terms.expiresOn().isBefore(today())) throw invalid("Choose today or a later date in UK time.");
        var current = latest == null ? null : latest.quote();
        if (input.expectedRevision() != (current == null ? 0 : current.revision())
                || !input.expectedState().equals(current == null ? "NONE" : current.state())) throw changed();
        if (current != null) {
            if ("ACCEPTED".equals(current.state())) throw changed();
            if ("PUBLISHED".equals(current.state()) && !current.terms().expiresOn().isBefore(today()))
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Withdraw the current quote before replacing it.");
            if ("DRAFT".equals(current.state()) && !quotes.supersede(current.id())) throw changed();
        }
        int revision = input.expectedRevision() + 1;
        quotes.insert(actor.workspaceId(), request, revision, scope(actor), input.submissionKey(), terms);
        record(actor, request, "DRAFT", "Version " + revision + " saved for James to review.", false);
        return page(actor, request);
    }

    private Row current(UUID workspace, UUID request, UUID id, Integer revision) {
        return quotes.latest(workspace, request)
                .filter(row -> row.quote().id().equals(id) && Objects.equals(revision, row.quote().revision()))
                .orElseThrow(ProjectQuoteService::changed);
    }

    public enum Action { PUBLISH, WITHDRAW, INVOICE }

    public TeamPage review(Authentication auth, UUID request, UUID id, Review input, Action action) {
        var actor = staff(auth, request);
        requireActor(actor, input.actorScope());
        if (actor.ownerId() == null) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "James must review this quote.");
        if (!input.confirmed()) throw invalid("Confirm this version and action before proceeding.");
        var latest = current(actor.workspaceId(), request, id, input.revision());
        var quote = latest.quote();
        String version = "Quote version " + quote.revision();
        var recipient = recipient(actor, request);
        if (action != Action.WITHDRAW && (recipient == null || !recipient.id().equals(input.clientId())))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Check the active linked client and reload the quote.");
        switch (action) {
            case PUBLISH -> {
                if ("PUBLISHED".equals(quote.state()) && input.clientId().equals(latest.clientId())) break;
                if (!"DRAFT".equals(quote.state()) || quote.terms().expiresOn().isBefore(today())) throw changed();
                if (!quotes.publish(id, actor.ownerId(), recipient.id())) throw changed();
                record(actor, request, "PUBLISHED", version + " is ready to review in Project quotes.", true);
            }
            case WITHDRAW -> {
                if ("WITHDRAWN".equals(quote.state())) break;
                if (!quotes.withdraw(id)) throw changed();
                record(actor, request, "WITHDRAWN", version + " was withdrawn.", true);
            }
            case INVOICE -> {
                if (!"ACCEPTED".equals(quote.state()) || !recipient.id().equals(latest.clientId())) throw changed();
                if (quote.billingDraftId() != null) break;
                // The billing workflow separates one-off payments and subscriptions. Never roll both into a single charge.
                boolean oneOff = quote.terms().oneOffPence() > 0;
                String cadence = oneOff ? "ONCE" : "MONTHLY";
                StringBuilder terms = new StringBuilder("Agreed in " + version + ".\n");
                for (Line line : quote.terms().lines()) {
                    if (line.cadence().equals(cadence)) terms.append(line.label()).append(" · £")
                            .append(BigDecimal.valueOf(line.amountPence(), 2).toPlainString()).append('\n');
                }
                if (oneOff && quote.terms().monthlyPence() > 0) terms.append("Monthly items are separate.");
                if (!oneOff) terms.append("Recurring monthly payment. Subscription consent is separate.");
                var draft = billing.create(auth, request, UUID.randomUUID(), oneOff ? "FULL" : "MONTHLY",
                        version + (oneOff ? " · One-off work" : " · Monthly work"),
                        oneOff ? quote.terms().oneOffPence() : quote.terms().monthlyPence(), terms.toString());
                if (!quotes.link(id, draft.id())) throw changed();
            }
        }
        return page(actor, request);
    }

    private ClientPage page(ClientPortalService.Access project) {
        UUID request = project.project().id();
        return new ClientPage(project.clientId(), project.workspaceId(), request, today(),
                quotes.published(project.workspaceId(), request, project.clientId()));
    }

    public ClientPage client(Authentication auth, UUID request) {
        return page(portal.requireProject(auth, request));
    }

    public ClientPage decide(Authentication auth, UUID request, UUID id, Decision input) {
        // The portal checks the project link and locks the active client credentials after the request.
        var project = portal.requireProject(auth, request);
        if (!project.clientId().equals(input.clientId()) || !project.workspaceId().equals(input.workspaceId()))
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please confirm your client account again.");
        var latest = current(project.workspaceId(), request, id, input.revision());
        if (!project.clientId().equals(latest.clientId())) throw changed();
        boolean changes = "CHANGES_REQUESTED".equals(input.decision());
        if (!changes && !"ACCEPTED".equals(input.decision())) throw invalid("Choose how to respond.");
        if (!changes && input.feedback() != null && !input.feedback().isBlank()) throw invalid("Request changes to leave feedback.");
        String feedback = changes ? text(input.feedback(), 2000, "the changes you need") : "";
        var quote = latest.quote();
        if (quote.state().equals(input.decision()) && quote.feedback().equals(feedback)) return page(project);
        if (!"PUBLISHED".equals(quote.state()) || quote.terms().expiresOn().isBefore(today())) throw changed();
        if (!quotes.decide(id, project.clientId(), input.decision(), feedback)) throw changed();
        record(null, request, input.decision(), "Quote version " + quote.revision() +
                (changes ? " has a change request. See Project quotes for details." : " was accepted."), true);
        return page(project);
    }
}
