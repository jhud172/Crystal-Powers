package com.crystalpower.website;

import com.crystalpower.website.repository.SalesRepository.Segment;
import com.crystalpower.website.repository.SalesRepository.Task;
import com.crystalpower.website.repository.SupportRepository;
import com.crystalpower.website.repository.TeamIdentityRepository;
import com.crystalpower.website.security.OwnerPrincipal;
import com.crystalpower.website.security.TeamPrincipal;
import com.crystalpower.website.security.TeamRole;
import com.crystalpower.website.service.SalesService;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import javax.sql.DataSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

import static java.util.UUID.randomUUID;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = "spring.datasource.url=${crystal.test.database-url:jdbc:h2:mem:crystal-sales;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1;LOCK_TIMEOUT=10000}")
@AutoConfigureMockMvc
@Transactional
class SalesWorkflowTests {
    @Autowired DataSource dataSource;
    @Autowired JdbcTemplate db;
    @Autowired PlatformTransactionManager transactions;
    @Autowired SupportRepository requests;
    @Autowired TeamIdentityRepository teams;
    @Autowired SalesService sales;
    @Autowired MockMvc mvc;
    private UUID owner = randomUUID(), workspace = randomUUID(), member = randomUUID(), client = randomUUID();
    private Authentication root, staff;
    private boolean postgres;

    @BeforeEach void fixture() throws Exception {
        try (var connection = dataSource.getConnection()) {
            postgres = connection.getMetaData().getDatabaseProductName().equals("PostgreSQL");
            String url = connection.getMetaData().getURL();
            if (postgres) assertThat(url).matches("jdbc:postgresql://127\\.0\\.0\\.1:(55432|55447)/crystal_rebuild_test[a-z0-9_]*");
            else assertThat(url).startsWith("jdbc:h2:mem:crystal-sales");
        }
        if (!TransactionSynchronizationManager.isActualTransactionActive()) return; // Independent race fixture below.
        if (postgres) db.execute("TRUNCATE TABLE public.admin_account CASCADE"); // Rolled back with each test.
        insertOwner();
        insertWorkspace();
        insertStaff();
        root = auth(new OwnerPrincipal(owner, "owner@example.invalid", 0), "OWNER");
        db.update("INSERT INTO client_account(id,workspace_id,email,display_name) VALUES(?,?,'client@example.invalid','Fixture')", client,workspace);
    }

    private void insertOwner() {
        db.update("INSERT INTO admin_account(id,email,password_hash,encrypted_totp,mfa_enabled) VALUES(?,'owner@example.invalid','unused','unused',TRUE)",owner);
    }
    private void insertWorkspace() {
        db.update("INSERT INTO team_workspace(id,owner_id,name) VALUES(?,?,'Synthetic sales')",workspace,owner);
    }
    private void insertStaff() {
        String email = member + "@example.invalid";
        db.update("INSERT INTO team_account(id,workspace_id,email,display_name,role,state,mfa_enabled) VALUES(?,?,?,'Fixture','SUPPORT','ACTIVE',TRUE)",member,workspace,email);
        staff = auth(new TeamPrincipal(member,workspace,email,"Fixture",TeamRole.SUPPORT,0),"TEAM");
    }
    private Authentication auth(Object principal, String role) {
        return UsernamePasswordAuthenticationToken.authenticated(principal, null, List.of(new SimpleGrantedAuthority("ROLE_" + role)));
    }
    private UUID request(String intent, String source) {
        return requests.create(randomUUID(),"synthetic",workspace,"Private fixture","private@example.invalid",
                intent,"Private subject",source,"{}").id();
    }

    @Test void internalDatesOutcomesAndRetriesLeaveClientTrackingAndMessagesAlone() throws Exception {
        var first = request("website","Contact page");
        var second = request("app","Services page");
        var today = sales.agenda(root,false,0).today();
        var url = "/api/team/sales/requests/" + first;
        mvc.perform(get(url).with(authentication(staff))).andExpect(status().isOk()).andExpect(jsonPath("$.version").value(0));
        var body = "{\"expectedVersion\":0,\"outcome\":\"QUALIFIED\",\"followUpOn\":\"" + today.minusDays(1) + "\"}";
        mvc.perform(put(url).with(authentication(staff)).contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isForbidden());
        for (int retry=0; retry<2; retry++) {
            mvc.perform(put(url).with(authentication(staff)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.version").value(1));
        }
        mvc.perform(put(url).with(authentication(staff)).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"expectedVersion\":0,\"outcome\":\"WON\"}")).andExpect(status().isConflict());
        assertThat(requests.events(first)).singleElement().satisfies(event -> assertThat(event.customerVisible()).isFalse());
        sales.review(root,second,0,"OPEN",today.plusDays(1),null);
        assertThat(sales.agenda(staff,false,0).tasks()).extracting(Task::requestId).containsExactly(first,second);
        sales.review(staff,first,1,"LOST",null,"BUDGET");
        assertThat(sales.agenda(root,false,0).tasks()).extracting(Task::requestId).containsExactly(second);
        assertThat(sales.get(root,first).lossReason()).isEqualTo("BUDGET");
        assertThat(requests.messages(first)).isEmpty();
        assertThat(requests.request(workspace,first,false).orElseThrow().version()).isZero();
        assertThat(sales.report(root)).filteredOn(s -> s.source().equals("contact")).extracting(Segment::lost).containsExactly(1L);
    }

    @Test void rejectsInvalidCombinationsSupportForeignRequestsAndRevokedAccess() throws Exception {
        var id = request("website","Contact page");
        var url = "/api/team/sales/requests/" + id;
        for (String values : List.of("\"outcome\":\"LOST\"", "\"outcome\":\"LOST\",\"lossReason\":\"private text\"",
                "\"outcome\":\"OPEN\",\"lossReason\":\"BUDGET\"", "\"outcome\":\"WON\",\"followUpOn\":\"2027-01-01\"",
                "\"outcome\":\"NEW\"", "\"outcome\":\"OPEN\",\"followUpOn\":\"2027-02-30\"")) {
            mvc.perform(put(url).with(authentication(root)).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"expectedVersion\":0," + values + "}")).andExpect(status().isBadRequest());
        }
        mvc.perform(get("/api/team/sales/requests/" + request("support","Contact page")).with(authentication(staff)))
                .andExpect(status().isNotFound());
        db.update("UPDATE support_request SET workspace_id=NULL WHERE id=?",id);
        mvc.perform(get(url).with(authentication(root))).andExpect(status().isNotFound());
        assertThat(sales.report(root)).isEmpty();
        db.update("UPDATE team_account SET role='ADMIN' WHERE id=?",member);
        mvc.perform(get("/api/admin/sales/report").with(authentication(staff))).andExpect(status().isForbidden());
        assertThatThrownBy(() -> sales.report(staff)).isInstanceOf(ResponseStatusException.class);
        db.update("UPDATE team_account SET role='MEMBER' WHERE id=?",member);
        assertThatThrownBy(() -> sales.agenda(staff,false,0)).isInstanceOf(ResponseStatusException.class);
        db.update("UPDATE team_account SET state='SUSPENDED' WHERE id=?",member);
        mvc.perform(get(url).with(authentication(staff))).andExpect(status().isUnauthorized());
        assertThat(requests.events(id)).isEmpty();
    }

    @Test void groupsOnlyReviewedSalesByAllowlistedSourceAndServiceWithoutPrivatePayloads() throws Exception {
        var pending = request("app","Contact page");
        request("support","Contact page");
        for (String excluded : List.of("TEST","DUPLICATE","NON_SALES")) {
            var ignored = request("website","Services page");
            sales.review(root,ignored,0,excluded,null,null);
            payment(bill(ignored,"FULL",50000,true),50000,0,true);
        }
        var unknown = request("legacy","private@example.invalid");
        sales.review(root,unknown,0,"QUALIFIED",null,null);
        assertThat(sales.agenda(root,true,0).tasks()).extracting(Task::requestId).containsExactly(pending);
        var report = sales.report(root);
        assertThat(report).containsExactly(
                new Segment("app","contact",1,0,0,0,0,0,0,0,0,0,0,0,0),
                new Segment("unknown","unknown",0,1,1,0,0,0,0,0,0,0,0,0,0));
        String response = mvc.perform(get("/api/admin/sales/report").with(authentication(root)))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store"))
                .andReturn().getResponse().getContentAsString();
        assertThat(response).doesNotContain("private","Private","example.invalid",unknown.toString(),pending.toString(),client.toString());
    }

    @Test void dueNowAndUndatedQueuesCoverOnlyActiveSalesAndKeepPagination() throws Exception {
        var today = sales.agenda(root, false, 0).today();
        var late = request("website", "Contact page");
        var due = request("system", "Services page");
        sales.review(root, late, 0, "OPEN", today.minusDays(3), null);
        sales.review(root, due, 0, "QUALIFIED", today, null);
        sales.review(root, request("website", "Contact page"), 0, "OPEN", today.plusDays(1), null);
        sales.review(root, request("website", "Contact page"), 0, "LOST", null, "BUDGET");
        sales.review(root, request("app", "Services page"), 0, "WON", null, null);
        sales.review(root, request("website", "Contact page"), 0, "DUPLICATE", null, null);
        request("website", "Contact page");
        request("support", "Contact page");
        for (int i = 0; i < 11; i++) {
            sales.review(staff, request("website", "Services page"), 0, i == 0 ? "OPEN" : "QUALIFIED", null, null);
        }
        String url = "/api/team/sales/due";
        mvc.perform(get(url).param("list", "DUE").with(authentication(staff)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.tasks.length()").value(2))
                .andExpect(jsonPath("$.tasks[0].requestId").value(late.toString()))
                .andExpect(jsonPath("$.tasks[1].requestId").value(due.toString()));
        mvc.perform(get(url).param("list", "UNDATED").with(authentication(root)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.tasks.length()").value(10))
                .andExpect(jsonPath("$.more").value(true));
        mvc.perform(get(url).param("list", "UNDATED").param("page", "1").with(authentication(staff)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.tasks.length()").value(1))
                .andExpect(jsonPath("$.more").value(false));
        mvc.perform(get(url).param("list", "OTHER").with(authentication(root))).andExpect(status().isBadRequest());
        mvc.perform(get(url).param("unreviewed", "true").with(authentication(staff)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.tasks.length()").value(1));
        db.update("UPDATE team_account SET role='MEMBER' WHERE id=?", member);
        mvc.perform(get(url).param("list", "UNDATED").with(authentication(staff))).andExpect(status().isForbidden());
    }

    private UUID received(LocalDate day, long seconds) {
        UUID id = request("website", "Services page");
        db.update("UPDATE support_request SET created_at=? WHERE id=?",
                day.atStartOfDay(ZoneId.of("Europe/London")).plusSeconds(seconds).toOffsetDateTime(), id);
        return id;
    }

    @Test void comparisonUsesCompleteUkEnquiryDaysAndAllSubsequentOutcomes() throws Exception {
        var today = sales.agenda(root, false, 0).today();
        var split = today.minusDays(7);
        var start = today.minusDays(14);
        sales.review(root, received(start, -1), 0, "WON", null, null);
        var earlier = received(start, 0);
        sales.review(root, earlier, 0, "WON", null, null);
        payment(bill(earlier, "FULL", 90000, true), 90000, 90000, true);
        received(split, -1);
        var latest = received(split, 0);
        sales.review(root, latest, 0, "QUALIFIED", null, null);
        quote(latest, 1, 75000, 1000, "PUBLISHED");
        payment(bill(latest, "DEPOSIT", 30000, true), 30000, 10000, true);
        sales.review(root, received(split, 1), 0, "TEST", null, null);
        received(today, -1);
        received(today, 0);
        var report = sales.compare(root, 7);
        assertThat(report.earlier().from()).isEqualTo(start);
        assertThat(report.earlier().through()).isEqualTo(split.minusDays(1));
        assertThat(report.recent().from()).isEqualTo(split);
        assertThat(report.recent().through()).isEqualTo(today.minusDays(1));
        assertThat(report.earlier().rows()).containsExactly(
                new Segment("website","services",1,1,0,1,0,0,0,0,90000,0,90000,90000,0));
        assertThat(report.recent().rows()).containsExactly(
                new Segment("website","services",1,1,1,0,0,1,75000,1000,30000,1,30000,10000,0));
        String url = "/api/admin/sales/comparison";
        String response = mvc.perform(get(url).param("days", "7").with(authentication(root)))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.recent.rows[0].paid").value(1))
                .andReturn().getResponse().getContentAsString();
        assertThat(response).doesNotContain("private", "Private", "example.invalid", earlier.toString(), latest.toString());
        for (int days : List.of(30, 90)) {
            var longer = sales.compare(root, days);
            assertThat(longer.recent().rows().get(0).enquiries()).isEqualTo(3);
            assertThat(longer.earlier().rows()).isEmpty();
        }
        mvc.perform(get(url).param("days", "1000").with(authentication(root))).andExpect(status().isBadRequest());
        mvc.perform(get(url).param("days", "7").with(authentication(staff))).andExpect(status().isForbidden());
        assertThatThrownBy(() -> sales.compare(staff, 7)).isInstanceOf(ResponseStatusException.class);
    }

    @Test void eachQuoteInvoiceAndCaptureIsCountedOnceAndTestModeIsIgnored() {
        var id = request("website","Services page");
        sales.review(root,id,0,"WON",null,null);
        quote(id,1,60000,0,"CHANGES_REQUESTED");
        quote(id,2,90000,1500,"ACCEPTED");
        var deposit = bill(id,"DEPOSIT",20000,true);
        var balance = bill(id,"BALANCE",70000,true);
        var monthly = bill(id,"MONTHLY",1500,true);
        var sandbox = bill(id,"FULL",90000,false);
        payment(sandbox,90000,0,false);
        var captured = payment(deposit,20000,5000,true);
        link(captured,deposit,20000); // Repeated link cannot multiply a provider capture.
        payment(balance,70000,70000,true);
        for (String state : List.of("paid","open","void","draft")) {
            db.update("INSERT INTO billing_client_invoice(invoice_id,bill_id,live_mode,provider_created,state,total_pence,paid_pence) VALUES(?,?,TRUE,1,?,1500,?)",
                    "in_" + state,monthly,state,state.equals("paid") ? 1500 : 0);
        }
        payment(monthly,1500,0,true);
        var refunded = request("website","Services page");
        sales.review(staff,refunded,0,"OPEN",null,null);
        payment(bill(refunded,"FULL",10000,true),10000,10000,true);
        assertThat(sales.report(root)).containsExactly(
                new Segment("website","services",0,2,0,1,0,1,90000,1500,103000,1,101500,85000,0));
    }

    @Test void withdrawnQuoteDoesNotResurrectAnEarlierPriceOrIncludeDraftBills() {
        var id = request("website","Contact page");
        sales.review(root,id,0,"QUALIFIED",null,null);
        quote(id,1,60000,0,"CHANGES_REQUESTED");
        quote(id,2,80000,1500,"PUBLISHED");
        db.update("""
                INSERT INTO project_quote(id,workspace_id,request_id,revision,submission_key,created_by,state,scope,exclusions,
                    milestones,lines_json,one_off_pence,monthly_pence,expires_on)
                VALUES(?,?,?,3,?,'Synthetic','DRAFT','Scope','Exclusions','Delivery','[]',100000,0,CURRENT_DATE)
                """,randomUUID(),workspace,id,randomUUID());
        var unissued = bill(id,"FULL",80000,true);
        db.update("DELETE FROM billing_intent WHERE bill_id=?",unissued);
        var withdrawn = bill(id,"DEPOSIT",20000,true);
        db.update("UPDATE billing_intent SET withdrawn_at=CURRENT_TIMESTAMP WHERE bill_id=?",withdrawn);
        assertThat(sales.report(root)).containsExactly(new Segment("website","contact",0,1,1,0,0,1,80000,1500,0,0,0,0,0));
        db.update("UPDATE project_quote SET state='WITHDRAWN' WHERE request_id=? AND revision=2",id);
        assertThat(sales.report(root)).containsExactly(new Segment("website","contact",0,1,1,0,0,0,0,0,0,0,0,0,0));
    }

    @Test void flagsSharedOrUnconfirmedReceiptsWithoutAttributingOrGuessingRefunds() {
        var one = request("app","Contact page");
        var two = request("app","Contact page");
        sales.review(root,one,0,"WON",null,null);
        sales.review(root,two,0,"OPEN",null,null);
        var first = bill(one,"DEPOSIT",3000,true);
        var second = bill(two,"FULL",7000,true);
        var shared = payment(first,3000,1000,true);
        link(shared,second,2000);
        assertThat(sales.report(root)).containsExactly(new Segment("app","contact",0,2,0,1,0,0,0,0,10000,0,0,0,2));
        db.update("DELETE FROM billing_payment_link WHERE bill_id=?",second);
        db.update("UPDATE billing_intent SET payment_state='PAID' WHERE bill_id=?",second);
        assertThat(sales.report(root)).containsExactly(new Segment("app","contact",0,2,0,1,0,0,0,0,10000,1,3000,1000,1));
    }

    private void quote(UUID request, int revision, long amount, long monthly, String state) {
        db.update("""
                INSERT INTO project_quote(id,workspace_id,request_id,revision,submission_key,created_by,state,scope,exclusions,
                    milestones,lines_json,one_off_pence,monthly_pence,expires_on,published_by,published_at,client_id,decided_at,feedback)
                VALUES(?,?,?,?,?,'Synthetic',?,'Scope','Exclusions','Delivery','[]',?,?,CURRENT_DATE,?,CURRENT_TIMESTAMP,?,CASE WHEN ? THEN CURRENT_TIMESTAMP ELSE NULL END,?)
                """,randomUUID(),workspace,request,revision,randomUUID(),state,amount,monthly,owner,client,
                state.equals("ACCEPTED") || state.equals("CHANGES_REQUESTED"),state.equals("CHANGES_REQUESTED") ? "Revise" : "");
    }
    private UUID bill(UUID request,String purpose,long amount,boolean live) {
        var bill = randomUUID();
        db.update("""
                INSERT INTO billing_payment_request(id,workspace_id,request_id,submission_key,purpose,title,amount_pence,terms,created_by_owner)
                VALUES(?,?,?,?,?,'Synthetic',?,'Terms',?)
                """,bill,workspace,request,randomUUID(),purpose,amount,owner);
        db.update("INSERT INTO billing_intent(bill_id,account_id,live_mode) VALUES(?,?,?)",bill,client,live);
        return bill;
    }
    private String payment(UUID bill, long amount, long refund, boolean live) {
        var id = "pi_" + randomUUID();
        db.update("""
                INSERT INTO billing_provider_payment(payment_id,customer_id,live_mode,state,amount_pence,received_pence,captured_pence,refunded_pence)
                VALUES(?,'fixture',?,'succeeded',?,?,?,?)
                """,id,live,amount,amount,amount,refund);
        link(id,bill,amount);
        return id;
    }
    private void link(String id, UUID bill, long amount) {
        db.update("INSERT INTO billing_payment_link(allocation_reference,bill_id,payment_id,allocated_pence) VALUES(?,?,?,?)",
                randomUUID().toString(),bill,id,amount);
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void realLockWaitRechecksBothVersionAndRole() {
        // Reuse only the disposable database's foreign keys. Remove just this committed fixture.
        var owners = db.queryForList("SELECT id FROM admin_account",UUID.class);
        if (owners.isEmpty()) insertOwner(); else owner = owners.get(0);
        var workspaces = db.queryForList("SELECT id FROM team_workspace WHERE owner_id=?",UUID.class,owner);
        if (workspaces.isEmpty()) insertWorkspace(); else workspace = workspaces.get(0);
        insertStaff();
        var id = request("system","Contact page");
        try {
            assertThat(compete(() -> sales.review(staff,id,0,"OPEN",null,null),id,0)).isEqualTo(409);
            assertThat(compete(() -> {
                teams.lockWorkspace(workspace);
                db.update("UPDATE team_account SET role='MEMBER' WHERE id=?",member);
            },id,1)).isEqualTo(403);
            assertThat(requests.events(id)).hasSize(1);
            assertThat(db.queryForObject("SELECT outcome FROM sales_follow_up WHERE request_id=?",String.class,id)).isEqualTo("OPEN");
        } finally {
            db.update("DELETE FROM support_event WHERE request_id=?",id);
            db.update("DELETE FROM support_request WHERE id=?",id);
            db.update("DELETE FROM team_account WHERE id=?",member);
            if (workspaces.isEmpty()) db.update("DELETE FROM team_workspace WHERE id=?",workspace);
            if (owners.isEmpty()) db.update("DELETE FROM admin_account WHERE id=?",owner);
        }
    }

    private int compete(Runnable change, UUID id, int version) {
        var worker = Executors.newSingleThreadExecutor();
        var waiter = new AtomicInteger();
        var tx = new TransactionTemplate(transactions);
        String connection = postgres ? "SELECT pg_backend_pid()" : "SELECT SESSION_ID()";
        try {
            Future<Integer> contender = tx.execute(status -> {
                int holder = db.queryForObject(connection,Integer.class);
                change.run();
                var result = worker.submit(() -> {
                    try {
                        tx.executeWithoutResult(inner -> {
                            waiter.set(db.queryForObject(connection,Integer.class));
                            sales.review(staff,id,version,"QUALIFIED",null,null);
                        });
                        return 200;
                    } catch (ResponseStatusException ex) { return ex.getStatusCode().value(); }
                });
                long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
                while (System.nanoTime() < deadline && !result.isDone()) {
                    boolean blocked = waiter.get()!=0 && (postgres
                            ? db.queryForObject("SELECT ? = ANY(pg_blocking_pids(?))",Boolean.class,holder,waiter.get())
                            : db.queryForObject("SELECT COUNT(*) FROM information_schema.sessions WHERE session_id=? AND blocker_id=?",
                                    Integer.class,waiter.get(),holder)>0);
                    if (blocked) return result;
                    try { Thread.sleep(10); } catch (InterruptedException ex) { throw new IllegalStateException(ex); }
                }
                throw new AssertionError("The other review did not wait for the workspace lock");
            });
            return contender.get(10,TimeUnit.SECONDS);
        } catch (ExecutionException | InterruptedException | TimeoutException ex) {
            throw new AssertionError(ex);
        } finally { worker.shutdownNow(); }
    }
}
