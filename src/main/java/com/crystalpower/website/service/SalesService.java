package com.crystalpower.website.service;

import com.crystalpower.website.repository.SalesRepository;
import com.crystalpower.website.repository.SalesRepository.FollowUp;
import com.crystalpower.website.repository.SalesRepository.Segment;
import com.crystalpower.website.repository.SalesRepository.Task;
import com.crystalpower.website.repository.SalesRepository.TaskList;
import com.crystalpower.website.repository.SupportRepository;
import com.crystalpower.website.repository.TeamIdentityRepository;
import com.crystalpower.website.security.TeamPermission;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional
public class SalesService {
    public record Agenda(LocalDate today, List<Task> tasks, boolean more) {}
    public record Period(LocalDate from, LocalDate through, List<Segment> rows) {}
    public record Comparison(Period recent, Period earlier) {}
    private static final ZoneId UK = ZoneId.of("Europe/London");
    private static final Set<String> OUTCOMES = Set.of("OPEN","QUALIFIED","WON","LOST","TEST","DUPLICATE","NON_SALES");
    private static final Set<String> REASONS = Set.of("BUDGET","TIMING","OTHER_PROVIDER","NO_REPLY","NO_LONGER_NEEDED","OTHER");
    private final TeamAccessService access;
    private final TeamIdentityRepository teams;
    private final SupportRepository requests;
    private final SalesRepository sales;

    public SalesService(TeamAccessService access, TeamIdentityRepository teams, SupportRepository requests, SalesRepository sales) {
        this.access = access;
        this.teams = teams;
        this.requests = requests;
        this.sales = sales;
    }

    private TeamAccessService.Actor tracker(Authentication authentication, boolean write) {
        var actor = access.resolve(authentication);
        requireTracker(actor);
        if (write) {
            teams.lockWorkspace(actor.workspaceId());
            actor = access.resolveLocked(authentication);
            requireTracker(actor);
        }
        return actor;
    }

    private void requireTracker(TeamAccessService.Actor actor) {
        actor.require(TeamPermission.READ_SUPPORT);
        actor.require(TeamPermission.UPDATE_TRACKING);
    }

    private FollowUp current(TeamAccessService.Actor actor, UUID requestId, boolean lock) {
        requests.request(actor.workspaceId(), requestId, lock)
                .filter(request -> !"support".equals(request.intent()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "This enquiry is unavailable."));
        return sales.current(requestId);
    }

    public FollowUp get(Authentication authentication, UUID requestId) {
        return current(tracker(authentication, false), requestId, false);
    }

    public Agenda agenda(Authentication authentication, boolean unreviewed, int page) {
        return agenda(authentication, unreviewed ? TaskList.UNREVIEWED : TaskList.SCHEDULED, page);
    }

    public Agenda agenda(Authentication authentication, TaskList list, int page) {
        var actor = tracker(authentication, false);
        if (page < 0 || page > 100000) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid page.");
        LocalDate today = LocalDate.now(UK);
        var tasks = sales.tasks(actor.workspaceId(), list, today, page * 10);
        return new Agenda(today, tasks.subList(0, Math.min(tasks.size(), 10)), tasks.size() > 10);
    }

    public FollowUp review(Authentication authentication, UUID requestId, int expectedVersion, String outcome,
                           LocalDate followUpOn, String lossReason) {
        var actor = tracker(authentication, true);
        var current = current(actor, requestId, true);
        if (expectedVersion < 0 || outcome == null || !OUTCOMES.contains(outcome)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose how to classify this enquiry.");
        }
        if ("LOST".equals(outcome) ? lossReason == null || !REASONS.contains(lossReason) : lossReason != null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a reason only for lost enquiries.");
        }
        if (followUpOn != null && (!Set.of("OPEN","QUALIFIED").contains(outcome)
                || followUpOn.getYear() < 2000 || followUpOn.getYear() > 9999)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Only open or qualified enquiries can have a follow-up date.");
        }

        var next = new FollowUp(expectedVersion + 1, outcome, followUpOn, lossReason);
        // A retried PUT after a lost response confirms the same version, without a second audit event.
        if (next.equals(current)) return current;
        if (expectedVersion != current.version()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Someone else saved a review. Reload it before editing.");
        }
        sales.save(requestId, next);
        String detail = "Sales outcome changed to " + outcome.toLowerCase(java.util.Locale.UK).replace('_', ' ')
                + (lossReason == null ? "" : " (" + lossReason.toLowerCase(java.util.Locale.UK).replace('_', ' ') + ")")
                + (followUpOn == null ? "." : ". Follow up on " + followUpOn + ".");
        requests.event(requestId, actor.ownerId(), actor.memberId(), "SALES_REVIEW", detail, false);
        return next;
    }

    public List<Segment> report(Authentication authentication) {
        return sales.report(ownerWorkspace(authentication));
    }

    public Comparison compare(Authentication authentication, int days) {
        UUID workspace = ownerWorkspace(authentication);
        if (days != 7 && days != 30 && days != 90) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose 7, 30 or 90 complete days.");
        }
        LocalDate end = LocalDate.now(UK);
        LocalDate split = end.minusDays(days);
        LocalDate start = split.minusDays(days);
        var periods = sales.compare(workspace, start.atStartOfDay(UK).toOffsetDateTime(),
                split.atStartOfDay(UK).toOffsetDateTime(), end.atStartOfDay(UK).toOffsetDateTime());
        return new Comparison(new Period(split, end.minusDays(1), periods.recent()),
                new Period(start, split.minusDays(1), periods.earlier()));
    }

    private UUID ownerWorkspace(Authentication authentication) {
        var actor = access.resolve(authentication);
        if (actor.ownerId() == null || actor.memberId() != null) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the owner can view enquiry outcomes.");
        }
        return actor.workspaceId();
    }
}
