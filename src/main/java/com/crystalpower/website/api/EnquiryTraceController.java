package com.crystalpower.website.api;

import com.crystalpower.website.repository.EnquiryTraceRepository;
import com.crystalpower.website.repository.EnquiryTraceRepository.Incident;
import com.crystalpower.website.service.*;
import com.crystalpower.website.security.AttemptLimiter;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/client/products")
public class EnquiryTraceController {
    public record Checkout(@NotNull @Digits(integer=8,fraction=0)
                           @DecimalMin("1") @DecimalMax("99999999") BigDecimal confirmedPence,
                           @AssertTrue(message="Accept the monthly subscription terms before checkout.") boolean acceptedTerms) {}
    public record Setup(@NotBlank @Pattern(regexp="[a-z0-9][a-z0-9-]{0,47}") String fixture,
                        @AssertTrue boolean authorised) {}
    public record Verify(@AssertTrue boolean authorised) {}
    public record Site(String fixture, String challenge, String status, OffsetDateTime verifiedAt,
                       List<Incident> incidents) {}
    public record Dashboard(List<EnquiryTraceRepository.Product> products, Long monthlyPence, String terms,
                            boolean checkoutAvailable, boolean entitled, UUID bill, Site site) {}

    private final ClientAccessService access;
    private final EnquiryTraceRepository trace;
    private final EnquiryTraceStaging staging;
    private final StripeGateway stripe;
    private final EnquiryTraceOrders orders;
    private final BillingCheckoutService billing;
    private final EnquiryTraceMonitoring monitoring;
    private final AttemptLimiter limiter;

    public EnquiryTraceController(ClientAccessService access, EnquiryTraceRepository trace, EnquiryTraceStaging staging,
            StripeGateway stripe, EnquiryTraceOrders orders, BillingCheckoutService billing,
            EnquiryTraceMonitoring monitoring, AttemptLimiter limiter) {
        this.access = access;
        this.trace = trace;
        this.staging = staging;
        this.stripe = stripe;
        this.orders = orders;
        this.billing = billing;
        this.monitoring = monitoring;
        this.limiter = limiter;
    }

    @GetMapping
    public Dashboard dashboard(Authentication auth) {
        var actor = access.resolve(auth);
        boolean scoped = staging.enabled() && staging.workspace().equals(actor.workspaceId());
        Site view = scoped ? trace.site(actor.id()).map(s -> new Site(s.fixture(), s.challenge(),
                s.status(), s.verifiedAt(), trace.incidents(s.id()))).orElse(null) : null;
        Long price = scoped ? staging.monthlyPence() : null;
        return new Dashboard(trace.products(actor.id(), actor.workspaceId(), stripe.liveMode()), price,
                EnquiryTraceOrders.TERMS, price!=null && stripe.configured(), monitoring.entitled(actor),
                scoped ? trace.order(actor.id()).orElse(null) : null, view);
    }

    @PostMapping("/checkout")
    public Object checkout(Authentication auth, @Valid @RequestBody Checkout input) {
        limit(auth, "trace-checkout");
        UUID bill = orders.prepare(auth, input.confirmedPence().longValueExact());
        return Map.of("url", billing.checkout(auth, bill, input.acceptedTerms()));
    }

    @PostMapping("/site")
    public void setup(Authentication auth, @Valid @RequestBody Setup input) {
        limit(auth, "trace-site");
        try { monitoring.register(access.resolve(auth), input.fixture()); }
        catch (DuplicateKeyException conflict) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This fixture cannot be registered to this account.");
        }
    }

    @PostMapping("/site/verify")
    public void verify(Authentication auth, @Valid @RequestBody Verify input) {
        limit(auth, "trace-site");
        try { monitoring.verify(access.resolve(auth)); }
        catch (DuplicateKeyException conflict) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This fixture already has an authorised monitor.");
        }
    }

    @PostMapping("/site/pause")
    public void pause(Authentication auth) { monitoring.pause(access.resolve(auth)); }

    @PostMapping("/site/alerts/{incident}/dismiss")
    public void dismiss(Authentication auth, @PathVariable UUID incident) {
        monitoring.dismiss(access.resolve(auth), incident);
    }

    private void limit(Authentication auth, String key) {
        limiter.check(key+":"+access.resolve(auth).id(), 8, 60);
    }
}
