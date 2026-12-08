package com.crystalpower.website.service;

import com.crystalpower.website.repository.EnquiryTraceRepository;
import com.crystalpower.website.repository.EnquiryTraceRepository.Site;
import com.crystalpower.website.security.ClientPrincipal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

@Service
public class EnquiryTraceMonitoring {
    private final EnquiryTraceRepository trace;
    private final EnquiryTraceProbe probe;
    private final EnquiryTraceStaging staging;
    private final TransactionTemplate transactions;

    public EnquiryTraceMonitoring(EnquiryTraceRepository trace, EnquiryTraceProbe probe,
                                  EnquiryTraceStaging staging, TransactionTemplate transactions) {
        this.trace = trace;
        this.probe = probe;
        this.staging = staging;
        this.transactions = transactions;
    }

    public boolean entitled(ClientPrincipal actor) {
        return staging.enabled() && staging.workspace().equals(actor.workspaceId())
                && trace.entitled(actor.id(), actor.workspaceId(), now().toEpochSecond());
    }

    public Site register(ClientPrincipal actor, String fixture) {
        requireEntitlement(actor);
        staging.fixturePort();
        return trace.register(actor.id(), fixture);
    }

    public void verify(ClientPrincipal actor) {
        requireEntitlement(actor);
        var site = site(actor);
        if (site.verifiedAt()!=null) return;
        if (!probe.provesControl(site))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The fixture did not return your site-control challenge.");
        requireEntitlement(actor);
        if (!trace.verify(site, now()))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Site verification changed. Reload the fixture before trying again.");
    }

    public void pause(ClientPrincipal actor) { trace.pause(site(actor)); }

    public void dismiss(ClientPrincipal actor, UUID incident) { trace.dismiss(site(actor).id(), incident, now()); }

    public void runDue() {
        if (!staging.enabled()) return;
        var workspace = staging.workspace();
        staging.fixturePort();
        for (Site site : trace.due(now())) {
            if (Thread.currentThread().isInterrupted()) return;
            UUID lease = UUID.randomUUID();
            if (!trace.entitled(site.account(), workspace, now().toEpochSecond()) || !trace.claim(site, lease, now())) continue;
            boolean healthy = probe.provesControl(site)
                    && trace.entitled(site.account(), workspace, now().toEpochSecond())
                    && trace.site(site.account()).filter(current -> current.verifiedAt()!=null
                        && current.verifiedAt().equals(site.verifiedAt())).isPresent()
                    && probe.delivered(site);
            var finished = now();
            transactions.executeWithoutResult(status -> {
                if (!trace.entitled(site.account(), workspace, finished.toEpochSecond())) return;
                if (!trace.complete(site, lease, healthy ? "HEALTHY" : "DELIVERY_FAILED", finished.plusMinutes(5))) return;
                if (healthy) trace.recover(site, finished);
                else trace.open(site, finished);
            });
        }
    }

    private Site site(ClientPrincipal actor) {
        if (!staging.workspace().equals(actor.workspaceId()))
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "This monitored fixture is unavailable.");
        return trace.site(actor.id()).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Set up a monitored fixture first."));
    }

    private void requireEntitlement(ClientPrincipal actor) {
        if (!entitled(actor))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "An active, paid EnquiryTrace subscription is required.");
    }

    private static OffsetDateTime now() { return OffsetDateTime.now(ZoneOffset.UTC); }
}
