package com.crystalpower.website.service;

import com.crystalpower.website.repository.*;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class EnquiryTraceOrders {
    public static final String TERMS = "Monthly sandbox subscription. Renews until cancelled in Stripe's customer portal.";
    private final ClientAccessService access;
    private final ClientRepository clients;
    private final EnquiryTraceRepository trace;
    private final BillingRepository drafts;
    private final BillingFlowRepository billing;
    private final StripeGateway stripe;
    private final EnquiryTraceStaging staging;

    public EnquiryTraceOrders(ClientAccessService access, ClientRepository clients,
            EnquiryTraceRepository trace, BillingRepository drafts, BillingFlowRepository billing,
            StripeGateway stripe, EnquiryTraceStaging staging) {
        this.access = access;
        this.clients = clients;
        this.trace = trace;
        this.drafts = drafts;
        this.billing = billing;
        this.stripe = stripe;
        this.staging = staging;
    }

    @Transactional
    public UUID prepare(Authentication auth, long confirmedPence) {
        var principal = access.resolve(auth);
        if (!principal.workspaceId().equals(staging.workspace())) throw missing();
        stripe.requireConfigured();
        var client = clients.account(principal.id(), true).orElseThrow(EnquiryTraceOrders::missing);
        if (!client.state().equals("ACTIVE") || client.version()!=principal.credentialsVersion()
                || !client.email().endsWith("@example.test") || client.email().length()>150) throw missing();
        var previous = trace.order(client.id());
        if (previous.isPresent()) {
            var intent = billing.intent(previous.get(), true).orElseThrow();
            if (intent.withdrawalRequestedAt()!=null && intent.withdrawnAt()==null)
                throw new ResponseStatusException(HttpStatus.CONFLICT, "The previous request is being withdrawn. Refresh and try again.");
            if (intent.withdrawnAt()==null && !"canceled".equals(intent.subscriptionState())
                    && !"incomplete_expired".equals(intent.subscriptionState())) {
                if (drafts.draft(previous.get()).orElseThrow().amountPence()!=confirmedPence)
                    throw priceChanged();
                return previous.get();
            }
        }
        Long price = staging.monthlyPence();
        if (price == null || price != confirmedPence) throw priceChanged();
        UUID owner = trace.workspaceOwner(client.workspaceId()).orElseThrow(EnquiryTraceOrders::missing);
        UUID project = trace.createOrderProject(client.workspaceId(), client.id(), client.email(), client.displayName());
        clients.bind(client.id(), project);
        var draft = drafts.insert(client.workspaceId(), project, UUID.randomUUID(), "MONTHLY",
                "EnquiryTrace by Crystal Powers", price, TERMS, owner, null, "PRODUCT");
        billing.issue(draft.id(), client.id(), false);
        trace.recordOrder(client.id(), draft.id());
        return draft.id();
    }

    private static ResponseStatusException missing() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "This staging subscription is unavailable.");
    }

    private static ResponseStatusException priceChanged() {
        return new ResponseStatusException(HttpStatus.CONFLICT, "Reload the account to review the current price before checkout.");
    }
}
