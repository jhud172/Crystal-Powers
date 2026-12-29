package com.crystalpower.website;

import com.crystalpower.website.repository.SupportRepository;
import com.crystalpower.website.repository.TeamIdentityRepository;
import com.crystalpower.website.security.TeamPrincipal;
import com.crystalpower.website.security.TeamRole;
import com.crystalpower.website.service.ClientAccessService;
import com.crystalpower.website.service.OwnerService;
import com.crystalpower.website.service.TeamIdentityService;
import com.eatthepath.otp.TimeBasedOneTimePasswordGenerator;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import javax.crypto.spec.SecretKeySpec;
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
import org.springframework.test.web.servlet.MockMvc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties={
        "spring.datasource.url=jdbc:h2:mem:crystal-delivery-tests;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
        "app.owner.setup-token=synthetic-delivery-logic-setup-2026"
})
@AutoConfigureMockMvc
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class ProjectDeliveryTests {
    private static final String PASSWORD = "Synthetic-delivery-password-2026";
    @Autowired OwnerService owners;
    @Autowired TeamIdentityService identities;
    @Autowired TeamIdentityRepository teams;
    @Autowired ClientAccessService accounts;
    @Autowired SupportRepository requests;
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate db;
    private Authentication root, client;
    private UUID ownerId, workspace, request, clientId;
    private String teamPath, clientPath;

    @BeforeAll void workspace() throws Exception {
        var owner = owners.setup("synthetic-delivery-logic-setup-2026", "delivery-root@example.invalid", PASSWORD);
        ownerId = owner.id();
        var generator = new TimeBasedOneTimePasswordGenerator();
        var secret = new SecretKeySpec(new Base32().decode(owners.enrolmentSecret(ownerId)), generator.getAlgorithm());
        var proof = generator.generateOneTimePasswordString(secret, Instant.now());
        root = token(owners.verify(ownerId, owner.credentialsVersion(), proof).principal(), "OWNER");
        workspace = identities.workspaceId(ownerId);
    }

    @BeforeEach void project() {
        request = newRequest();
        var invite = accounts.provision(root, request);
        accounts.activate(invite.invitationToken(), PASSWORD);
        var principal = accounts.login(invite.email(), PASSWORD);
        client = token(principal, "CLIENT");
        clientId = principal.id();
        teamPath = "/api/team/support/requests/" + request + "/delivery";
        clientPath = "/api/client/projects/" + request + "/delivery";
    }

    @Test void explicitDecisionsBindToOneVersionAndDoNotDisclosePrivateNotes() throws Exception {
        requests.addMessage(request, UUID.randomUUID(), ownerId, null, "INTERNAL", "Internal marker");
        var first = command(root, 0, "SHARE", null).put("title", "Booking screen")
                .put("body", "Review the form").put("previewUrl", "https://preview.example.invalid/form");
        submit(root, first, 200);
        var feedback = command(client, 1, "FEEDBACK", 1).put("body", "Explain the date format.");
        submit(client, feedback, 200);
        var timeline = submit(root, command(root, 2, "REVISE", 1).put("body", "Date format updated."), 200);
        assertThat(timeline.at("/entries/1/change/target").asInt()).isEqualTo(1);
        var overview = read(client, "/api/client/projects/" + request + "/overview");
        assertThat(overview.path("deliveryIndex").size()).isEqualTo(2);
        assertThat(overview.at("/deliveryIndex/0/title").asText()).isEqualTo("Booking screen");
        assertThat(overview.at("/deliveryIndex/1/revision").asInt()).isEqualTo(3);
        assertThat(overview.at("/deliveryIndex/1/action").asText()).isEqualTo("REVISE");
        assertThat(overview.at("/deliveryIndex/1/target").asInt()).isEqualTo(1);
        assertThat(overview.toString()).doesNotContain("Review the form", "Explain the date format",
                "Date format updated", "preview.example.invalid", "Internal marker", "submissionKey", "Private brief");
        submit(client, command(client, 3, "APPROVE", 1), 409);
        submit(client, command(client, 2, "APPROVE", 3), 409);
        submit(root, command(root, 3, "APPROVE", 3), 403);
        submit(client, command(client, 3, "APPROVE", 3), 200);
        submit(client, command(client, 4, "APPROVE", 3), 409);
        var retry = submit(client, feedback, 200);
        assertThat(retry.path("entries").size()).isEqualTo(4);
        var markers = db.queryForList("SELECT detail FROM support_event WHERE request_id=? AND event LIKE 'DELIVERY_%' AND customer_visible", String.class, request);
        assertThat(markers).hasSize(4).contains("The client left feedback on a deliverable.");
        assertThat(markers.toString()).doesNotContain("Explain the date format", "Internal marker", "Private brief");
        assertThat(retry.toString()).doesNotContain("Internal marker", ownerId.toString(), "submissionKey", "Private brief");
        submit(client, feedback.put("body", "Different"), 409);
    }

    @Test void proposedPriceAndScheduleNeedAnExplicitDecisionAndLiveBillingPermission() throws Exception {
        share();
        submit(client, command(client, 1, "REQUEST_CHANGE", 1).put("body", "Add a calendar"), 200);
        submit(client, command(client, 2, "APPROVE", 1), 409);
        submit(root, command(root, 2, "REVISE", 1).put("body", "Different"), 409);
        var offer = command(root, 2, "OFFER_CHANGE", 2).put("body", "Extra work").put("price", "67.45");
        submit(root, offer, 400);
        submit(root, offer.put("days", "-1").put("price", "67.459"), 400);
        submit(root, offer.put("price", "67.45"), 200);
        var proposal = read(client, clientPath);
        var index = read(client, "/api/client/projects/" + request + "/overview").path("deliveryIndex");
        assertThat(index.at("/2/action").asText()).isEqualTo("OFFER_CHANGE");
        assertThat(index.toString()).doesNotContain("pricePence", "calendarDays", "Extra work");
        assertThat(proposal.at("/entries/2/change/pricePence").asInt()).isEqualTo(6745);
        assertThat(proposal.at("/entries/2/change/calendarDays").asInt()).isEqualTo(-1);
        var staff = teams.create(workspace, "delivery-support@example.invalid", "Support", TeamRole.SUPPORT);
        teams.activate(staff.id(), "synthetic");
        teams.acceptAuthenticator(staff.id(), 1L, 2);
        var support = token(new TeamPrincipal(staff.id(), workspace, staff.email(), staff.displayName(), TeamRole.SUPPORT, 2), "TEAM");
        var redacted = read(support, teamPath).at("/entries/2/change");
        assertThat(redacted.path("pricePence").isNull()).isTrue();
        assertThat(redacted.path("body").isNull()).isTrue();
        submit(support, offer.put("actorScope", "TEAM:" + staff.id()), 403);
        teams.change(workspace, staff.id(), 2, TeamRole.MEMBER, "ACTIVE");
        mvc.perform(get(teamPath).with(authentication(support))).andExpect(status().isUnauthorized());
        submit(client, command(client, 3, "ACCEPT_CHANGE", 2), 409);
        submit(client, command(client, 3, "ACCEPT_CHANGE", 3), 200);
        submit(client, command(client, 4, "DECLINE_CHANGE", 3), 409);
        submit(client, command(client, 4, "REQUEST_CHANGE", 1).put("body", "Another idea"), 200);
        submit(root, command(root, 5, "OFFER_CHANGE", 5).put("body", "Included").put("price", "0").put("days", "0"), 200);
        submit(client, command(client, 6, "DECLINE_CHANGE", 6), 200);
        submit(root, command(root, 7, "REVISE", 1).put("body", "Calendar ready"), 200);
    }

    @Test void handoverAndAftercareAreIndependentOfApprovalOrBilling() throws Exception {
        submit(root, command(root, 0, "ADD_STEP", null).put("title", "Owner guide"), 200);
        submit(client, command(client, 1, "RECEIVE_STEP", 1), 409);
        submit(client, command(client, 1, "COMPLETE_STEP", 1), 403);
        submit(root, command(root, 1, "COMPLETE_STEP", 1), 200);
        submit(client, command(client, 2, "RECEIVE_STEP", 1), 200);
        submit(root, command(root, 3, "REOPEN_STEP", 1), 200);
        submit(client, command(client, 4, "RECEIVE_STEP", 1), 409);
        submit(client, command(client, 4, "ASK_AFTERCARE", null).put("body", "Discuss updates"), 200);
        submit(client, command(client, 5, "ASK_AFTERCARE", null).put("body", "Repeat"), 409);
        submit(root, command(root, 5, "ACK_AFTERCARE", 5).put("body", "What should we cover?"), 200);
        assertThat(db.queryForObject("SELECT count(*) FROM support_message WHERE request_id=?", Integer.class, request)).isZero();
    }

    @Test void rejectsCrossAccountCrossRoleAndUnsafeInput() throws Exception {
        var other = newRequest();
        mvc.perform(get(clientPath.replace(request.toString(), other.toString())).with(authentication(client)))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/client/projects/" + other + "/overview").with(authentication(client)))
                .andExpect(status().isNotFound());
        mvc.perform(get(teamPath).with(authentication(client))).andExpect(status().isForbidden());
        var share = command(root, 0, "SHARE", null).put("title", "New").put("body", "Review");
        mvc.perform(post(teamPath).with(authentication(root)).contentType(MediaType.APPLICATION_JSON)
                .content(share.toString())).andExpect(status().isForbidden());
        submit(root, share.put("previewUrl", "javascript:invalid"), 400);
        submit(root, share.put("previewUrl", "https://name@preview.example.invalid"), 400);
        submit(root, share.put("previewUrl", "").put("clientId", UUID.randomUUID().toString()), 403);
        submit(client, command(client, 0, "SHARE", null).put("title", "New").put("body", "Review"), 403);
        submit(client, command(client, 0, "APPROVE", 1).put("target", 1.25), 400);
        submit(client, command(client, 0, "APPROVE", 1).put("actorScope", "CLIENT:" + UUID.randomUUID()), 403);
        db.update("UPDATE client_account SET credentials_version=credentials_version+1 WHERE id=?", clientId);
        mvc.perform(get(clientPath).with(authentication(client))).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/client/projects/" + request + "/overview").with(authentication(client)))
                .andExpect(status().isUnauthorized());
    }

    @Test void concurrentRetriesAndConflictingDecisionsSerialiseOnTheProject() throws Exception {
        share();
        var feedback = command(client, 1, "FEEDBACK", 1).put("body", "Keep this.");
        assertThat(race(feedback, feedback)).containsExactlyInAnyOrder(200, 200);
        assertThat(race(command(client, 2, "APPROVE", 1),
                command(client, 2, "REQUEST_CHANGE", 1).put("body", "One more change")))
                .containsExactlyInAnyOrder(200, 409);
        assertThat(read(root, teamPath).path("entries").size()).isEqualTo(3);
    }

    private List<Integer> race(ObjectNode first, ObjectNode second) throws Exception {
        var pool = Executors.newFixedThreadPool(2);
        var barrier = new CyclicBarrier(2);
        try {
            var jobs = List.of(first, second).stream().map(body -> (Callable<Integer>) () -> {
                barrier.await(5, TimeUnit.SECONDS);
                return mvc.perform(post(clientPath).with(authentication(client)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(body.toString()))
                        .andReturn().getResponse().getStatus();
            }).toList();
            var results = pool.invokeAll(jobs, 10, TimeUnit.SECONDS);
            return List.of(results.get(0).get(), results.get(1).get());
        } finally {
            pool.shutdownNow();
        }
    }

    private UUID newRequest() {
        return requests.create(UUID.randomUUID(), UUID.randomUUID().toString(), workspace,
                "Synthetic client", UUID.randomUUID() + "@example.invalid", "website", "Synthetic delivery",
                "isolated test", "{\"message\":\"Private brief\"}").id();
    }

    private void share() throws Exception {
        submit(root, command(root, 0, "SHARE", null).put("title", "Booking").put("body", "Review"), 200);
    }

    private ObjectNode command(Authentication actor, int revision, String action, Integer target) {
        var input = json.createObjectNode().put("submissionKey", UUID.randomUUID().toString())
                .put("clientId", clientId.toString()).put("expectedRevision", Integer.toString(revision))
                .put("action", action).put("actorScope", actor == client ? "CLIENT:" + clientId : "OWNER:" + ownerId);
        if (target != null) input.put("target", target.toString());
        return input;
    }

    private JsonNode submit(Authentication actor, ObjectNode input, int status) throws Exception {
        var response = mvc.perform(post(actor == client ? clientPath : teamPath)
                        .with(authentication(actor)).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(input.toString())).andExpect(status().is(status)).andReturn().getResponse();
        return json.readTree(response.getContentAsString());
    }

    private JsonNode read(Authentication actor, String path) throws Exception {
        var response = mvc.perform(get(path).with(authentication(actor))).andExpect(status().isOk()).andReturn().getResponse();
        return json.readTree(response.getContentAsString());
    }

    private static Authentication token(Object principal, String role) {
        return UsernamePasswordAuthenticationToken.authenticated(principal, null, List.of(new SimpleGrantedAuthority("ROLE_" + role)));
    }
}
