package com.crystalpower.website;

import com.crystalpower.website.repository.*;
import com.crystalpower.website.repository.ProjectQuoteRepository.Quote;
import com.crystalpower.website.security.*;
import com.crystalpower.website.service.*;
import com.crystalpower.website.service.ProjectQuoteService.*;
import com.eatthepath.otp.TimeBasedOneTimePasswordGenerator;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.time.*;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.*;
import javax.crypto.spec.SecretKeySpec;
import javax.sql.DataSource;
import org.apache.commons.codec.binary.Base32;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.server.ResponseStatusException;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties={
    "spring.datasource.url=${crystal.test.database-url:jdbc:h2:mem:crystal-quotes;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1;LOCK_TIMEOUT=10000}",
    "app.owner.setup-token=synthetic-quote-setup-local-only-2026"
})
@AutoConfigureMockMvc
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class ProjectQuoteTests {
    private static final String PASSWORD = "Synthetic-quote-password-local-2026";
    @Autowired DataSource dataSource;
    @Autowired JdbcTemplate db;
    @Autowired OwnerService owners;
    @Autowired TeamIdentityService identities;
    @Autowired TeamMemberService members;
    @Autowired TeamAuthenticationService authenticationService;
    @Autowired TeamIdentityRepository accounts;
    @Autowired SupportRepository requests;
    @Autowired ClientAccessService clients;
    @Autowired ProjectQuoteService service;
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @MockitoBean StripeGateway stripe;
    @MockitoBean EmailTransport mail;
    private Authentication owner, client;
    private UUID workspace, request, clientId;
    private String actor;
    private boolean postgres;
    private final LocalDate today = LocalDate.now(ZoneId.of("Europe/London"));

    @BeforeAll void isolatedDatabase() throws Exception {
        try (var connection = dataSource.getConnection()) {
            var url = connection.getMetaData().getURL();
            if (connection.getMetaData().getDatabaseProductName().equals("PostgreSQL")) {
                assertThat(url).matches("jdbc:postgresql://127\\.0\\.0\\.1:(55432|55447)/crystal_rebuild_test[a-z0-9_]*");
                postgres = true;
                cleanup();
            } else assertThat(url).startsWith("jdbc:h2:mem:crystal-quotes");
        }
        var account = owners.setup("synthetic-quote-setup-local-only-2026", "quote-owner@example.invalid", PASSWORD);
        owner = token(owners.verify(account.id(), account.credentialsVersion(), code(owners.enrolmentSecret(account.id()))).principal(), "OWNER");
        actor = "OWNER:" + account.id();
        workspace = identities.workspaceId(account.id());
    }

    @AfterAll void cleanup() {
        if (postgres) db.execute("TRUNCATE TABLE public.admin_account CASCADE");
    }

    @BeforeEach void project() {
        String email = "quote-" + UUID.randomUUID() + "@example.invalid";
        request = requests.create(UUID.randomUUID(), UUID.randomUUID().toString(), workspace, "Sample client",
                email, "website", "Synthetic quote", "isolated test", "{}").id();
        var invitation = clients.provision(owner, request);
        clients.activate(invitation.invitationToken(), PASSWORD);
        var principal = clients.login(email, PASSWORD);
        client = token(principal, "CLIENT");
        clientId = principal.id();
    }

    @AfterEach void noSendsOrPayments() { verifyNoInteractions(mail, stripe); }

    @Test void clientOverviewContainsOnlyTheLatestSharedDecisionMetadata() throws Exception {
        String path = "/api/client/projects/" + request + "/overview";
        var first = service.save(owner, request, draft(null)).quotes().get(0);
        mvc.perform(get(path).with(authentication(client))).andExpect(status().isOk())
                .andExpect(jsonPath("$.sharedQuote").doesNotExist())
                .andExpect(jsonPath("$.deliveryIndex").isEmpty());
        publish(first);
        mvc.perform(get(path).with(authentication(client))).andExpect(status().isOk())
                .andExpect(jsonPath("$.today").value(today.toString()))
                .andExpect(jsonPath("$.sharedQuote.revision").value(1))
                .andExpect(jsonPath("$.sharedQuote.expiresOn").value(today.toString()))
                .andExpect(jsonPath("$.sharedQuote.state").value("PUBLISHED"))
                .andExpect(jsonPath("$.sharedQuote.terms").doesNotExist())
                .andExpect(jsonPath("$.sharedQuote.id").doesNotExist());
        service.decide(client, request, first.id(), changes(first, "Private feedback"));
        var second = service.save(owner, request, draft(latest())).quotes().get(0);
        mvc.perform(get(path).with(authentication(client))).andExpect(status().isOk())
                .andExpect(jsonPath("$.sharedQuote.revision").value(1))
                .andExpect(jsonPath("$.sharedQuote.state").value("CHANGES_REQUESTED"))
                .andExpect(jsonPath("$.sharedQuote.feedback").doesNotExist());
        publish(second);
        service.decide(client, request, second.id(), accept(second));
        mvc.perform(get(path).with(authentication(client))).andExpect(status().isOk())
                .andExpect(jsonPath("$.sharedQuote.revision").value(2))
                .andExpect(jsonPath("$.sharedQuote.state").value("ACCEPTED"));
    }

    @Test void privateDraftReviewedThenChangedThenAcceptedAndBilled() throws Exception {
        var initial = draft(null);
        String teamPath = "/api/team/support/requests/" + request + "/quotes";
        String clientPath = "/api/client/projects/" + request + "/quotes";
        mvc.perform(post(teamPath).with(authentication(owner)).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsBytes(initial))).andExpect(status().isForbidden());
        mvc.perform(post(teamPath).with(authentication(owner)).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsBytes(initial))).andExpect(status().isOk())
                .andExpect(jsonPath("$.quotes[0].terms.oneOffPence").value(14501))
                .andExpect(jsonPath("$.quotes[0].terms.monthlyPence").value(2900));
        mvc.perform(get(teamPath).with(authentication(client))).andExpect(status().isForbidden());
        mvc.perform(get(clientPath).with(authentication(client))).andExpect(status().isOk())
                .andExpect(jsonPath("$.quotes").isEmpty());
        Quote first = service.save(owner, request, initial).quotes().get(0);
        assertThat(first.revision()).isEqualTo(1);
        rejected(409, () -> service.decide(client, request, first.id(), accept(first)));
        rejected(400, () -> service.review(owner, request, first.id(), new Review(actor, 1, clientId, false), Action.PUBLISH));
        rejected(409, () -> service.review(owner, request, first.id(), new Review(actor, 1, UUID.randomUUID(), true), Action.PUBLISH));
        publish(first);
        publish(first);
        rejected(409, () -> service.save(owner, request, draft(first)));
        rejected(409, () -> service.review(owner, request, first.id(), review(first), Action.INVOICE));
        rejected(400, () -> service.decide(client, request, first.id(), changes(first, " ")));
        service.decide(client, request, first.id(), changes(first, "Please revise the milestones."));
        rejected(409, () -> service.decide(client, request, first.id(), changes(first, "Overwrite")));
        var revision = service.save(owner, request, draft(latest())).quotes().get(0);
        assertThat(revision.revision()).isEqualTo(2);
        assertThat(service.client(client, request).quotes()).extracting(Quote::revision).containsExactly(1);
        publish(revision);
        rejected(409, () -> service.decide(client, request, first.id(), accept(first)));
        mvc.perform(post(clientPath + "/" + revision.id() + "/decision").with(authentication(client)).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(accept(revision))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.quotes[0].state").value("ACCEPTED"));
        assertThat(countBills()).isZero();
        rejected(409, () -> service.save(owner, request, draft(latest())));
        rejected(409, () -> service.review(owner, request, revision.id(), review(revision), Action.WITHDRAW));
        var approved = service.decide(client, request, revision.id(), accept(revision)).quotes().get(0);
        var linked = service.review(owner, request, revision.id(), review(approved), Action.INVOICE).quotes().get(0);
        assertThat(linked.billingDraftId()).isNotNull();
        assertThat(db.queryForObject("SELECT amount_pence FROM billing_payment_request WHERE id=? AND state='DRAFT' AND purpose='FULL'",
                Long.class, linked.billingDraftId())).isEqualTo(14501);
        assertThat(db.queryForObject("SELECT COUNT(*) FROM billing_intent WHERE bill_id=?", Integer.class, linked.billingDraftId())).isZero();
        var page = service.client(client, request);
        assertThat(page.quotes().get(0).billingDraftId()).isNull();
        assertThat(json.writeValueAsString(page)).doesNotContain(actor, initial.submissionKey().toString(), linked.billingDraftId().toString());
    }

    @Test void validatesAmountsExpiryRetriesCompetingEditsAndWithdrawal() {
        for (String amount : List.of("0", "-1", "0.2", "100000000")) {
            rejected(400, () -> service.save(owner, request, new Save(actor, UUID.randomUUID(), 0, "NONE", "Scope",
                    "None", "Test", today, List.of(new Item("Build", "ONCE", new BigDecimal(amount))))));
        }
        var input = draft(null);
        var first = service.save(owner, request, input).quotes().get(0);
        rejected(409, () -> service.save(owner, request, draft(null)));
        rejected(409, () -> service.save(owner, request, new Save(actor, input.submissionKey(), 0, "NONE",
                "Changed scope", "None", "Test", today, input.lines())));
        var second = service.save(owner, request, draft(first)).quotes().get(0);
        rejected(409, () -> publish(first));
        publish(second);
        service.review(owner, request, second.id(), review(second), Action.WITHDRAW);
        rejected(409, () -> service.decide(client, request, second.id(), accept(second)));
        var third = service.save(owner, request, draft(latest())).quotes().get(0);
        publish(third);
        db.update("UPDATE project_quote SET expires_on=? WHERE id=?", today.minusDays(1), third.id());
        rejected(409, () -> service.decide(client, request, third.id(), accept(third)));
        rejected(409, () -> service.decide(client, request, third.id(), changes(third, "Too late")));
        assertThat(service.client(client, request).quotes()).extracting(Quote::revision).containsExactly(3, 2);
    }

    @Test void onlyOwnerCanPublishAndBothActorsAreRecheckedAfterRevocation() throws Exception {
        var created = members.create(owner, "quote-admin@example.invalid", "Synthetic admin", TeamRole.ADMIN);
        identities.activate(created.invitationPath().split("#token=")[1], PASSWORD);
        var member = accounts.credentials(created.member().id(), false).orElseThrow().member();
        String secret = authenticationService.setup(member.id(), member.credentialsVersion());
        var admin = token(authenticationService.verify(member.id(), member.credentialsVersion(), code(secret)), "TEAM");
        var input = draft(null);
        var quote = service.save(admin, request, new Save("TEAM:" + member.id(), input.submissionKey(), 0, "NONE",
                input.scope(), input.exclusions(), input.milestones(), today, input.lines())).quotes().get(0);
        rejected(403, () -> service.review(admin, request, quote.id(),
                new Review("TEAM:" + member.id(), 1, clientId, true), Action.PUBLISH));
        members.change(owner, member.id(), ((TeamPrincipal) admin.getPrincipal()).credentialsVersion(), TeamRole.SUPPORT, "ACTIVE");
        rejected(401, () -> service.team(admin, request));
        publish(quote);
        rejected(401, () -> service.decide(client, request, quote.id(), new Decision(UUID.randomUUID(), workspace, 1, "ACCEPTED", "")));
        var other = requests.create(UUID.randomUUID(), UUID.randomUUID().toString(), workspace, "Other client",
                "other@example.invalid", "app", "Other project", "isolated test", "{}").id();
        rejected(404, () -> service.client(client, other));
        rejected(404, () -> service.decide(client, other, quote.id(), accept(quote)));
        clients.suspend(owner, request, ((ClientPrincipal) client.getPrincipal()).credentialsVersion());
        rejected(401, () -> service.decide(client, request, quote.id(), accept(quote)));
        assertThat(latest().state()).isEqualTo("PUBLISHED");
    }

    @Test void monthlyOnlyPreparesOneUnissuedDraftWithoutCreatingASubscription() {
        var input = draft(null);
        var quote = service.save(owner, request, new Save(actor, input.submissionKey(), 0, "NONE", input.scope(),
                input.exclusions(), input.milestones(), today, List.of(input.lines().get(2)))).quotes().get(0);
        publish(quote);
        service.decide(client, request, quote.id(), accept(quote));
        var linked = service.review(owner, request, quote.id(), review(quote), Action.INVOICE).quotes().get(0);
        assertThat(db.queryForObject("SELECT amount_pence FROM billing_payment_request WHERE id=? AND state='DRAFT' AND purpose='MONTHLY'",
                Long.class, linked.billingDraftId())).isEqualTo(2900);
        assertThat(db.queryForObject("SELECT COUNT(*) FROM billing_intent WHERE bill_id=?", Integer.class, linked.billingDraftId())).isZero();
        assertThat(service.review(owner, request, quote.id(), review(quote), Action.INVOICE).quotes().get(0).billingDraftId())
                .isEqualTo(linked.billingDraftId());
        assertThat(countBills()).isEqualTo(1);
    }

    @Test void simultaneousDecisionsAndInvoiceRetriesSerialiseOnTheRequest() throws Exception {
        var quote = service.save(owner, request, draft(null)).quotes().get(0);
        publish(quote);
        var competing = race(() -> service.decide(client, request, quote.id(), accept(quote)),
                () -> service.decide(client, request, quote.id(), changes(quote, "Revise")));
        assertThat(competing).containsExactlyInAnyOrder(200, 409);
        if (latest().state().equals("CHANGES_REQUESTED")) {
            Quote revised = service.save(owner, request, draft(latest())).quotes().get(0);
            publish(revised);
            service.decide(client, request, revised.id(), accept(revised));
        }
        Quote approved = latest();
        Runnable prepare = () -> service.review(owner, request, approved.id(), review(approved), Action.INVOICE);
        assertThat(race(prepare, prepare)).containsExactly(200, 200);
        assertThat(countBills()).isEqualTo(1);
    }

    private List<Integer> race(Runnable first, Runnable second) throws Exception {
        var start = new CyclicBarrier(2);
        var executor = Executors.newFixedThreadPool(2);
        try {
            var a = executor.submit(() -> attempt(start, first));
            var b = executor.submit(() -> attempt(start, second));
            return List.of(a.get(15, TimeUnit.SECONDS), b.get(15, TimeUnit.SECONDS));
        } finally { executor.shutdownNow(); }
    }

    private static int attempt(CyclicBarrier start, Runnable action) throws Exception {
        start.await(5, TimeUnit.SECONDS);
        try { action.run(); return 200; }
        catch (ResponseStatusException failure) { return failure.getStatusCode().value(); }
    }

    private Save draft(Quote prior) {
        return new Save(actor, UUID.randomUUID(), prior == null ? 0 : prior.revision(), prior == null ? "NONE" : prior.state(),
                "Booking website", "Hosting", "Review " + (prior == null ? "first draft" : "updated scope"), today,
                List.of(new Item("Website", "ONCE", BigDecimal.valueOf(14000)),
                        new Item("Booking", "ONCE", BigDecimal.valueOf(501)),
                        new Item("Care", "MONTHLY", BigDecimal.valueOf(2900))));
    }

    private Quote latest() { return service.team(owner, request).quotes().get(0); }
    private Review review(Quote quote) { return new Review(actor, quote.revision(), clientId, true); }
    private void publish(Quote quote) { service.review(owner, request, quote.id(), review(quote), Action.PUBLISH); }
    private Decision accept(Quote quote) { return new Decision(clientId, workspace, quote.revision(), "ACCEPTED", ""); }
    private Decision changes(Quote quote, String note) { return new Decision(clientId, workspace, quote.revision(), "CHANGES_REQUESTED", note); }
    private int countBills() { return db.queryForObject("SELECT COUNT(*) FROM billing_payment_request WHERE request_id=?", Integer.class, request); }
    private static void rejected(int status, Runnable action) {
        assertThatThrownBy(action::run).isInstanceOfSatisfying(ResponseStatusException.class,
                failure -> assertThat(failure.getStatusCode().value()).isEqualTo(status));
    }
    private static String code(String secret) throws Exception {
        var generator = new TimeBasedOneTimePasswordGenerator();
        return generator.generateOneTimePasswordString(new SecretKeySpec(new Base32().decode(secret), generator.getAlgorithm()), Instant.now());
    }
    private static Authentication token(Object principal, String role) {
        return UsernamePasswordAuthenticationToken.authenticated(principal, null, List.of(new SimpleGrantedAuthority("ROLE_" + role)));
    }
}
