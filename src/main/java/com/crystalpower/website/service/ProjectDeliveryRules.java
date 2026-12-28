package com.crystalpower.website.service;

import com.crystalpower.website.repository.ProjectDeliveryRepository.Action;
import com.crystalpower.website.repository.ProjectDeliveryRepository.Change;
import com.crystalpower.website.repository.ProjectDeliveryRepository.Entry;
import java.math.BigDecimal;
import java.net.URI;
import java.net.URISyntaxException;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import static com.crystalpower.website.repository.ProjectDeliveryRepository.Action.*;
import static com.crystalpower.website.service.ProjectDeliveryService.conflict;

final class ProjectDeliveryRules {
    private ProjectDeliveryRules() {}

    static Change clean(ProjectDeliveryService.Command input) {
        Action action = input.action();
        Integer target = input.target() == null ? null : Integer.valueOf(input.target());
        boolean standalone = action == SHARE || action == ADD_STEP || action == ASK_AFTERCARE;
        if (standalone != (target == null)) throw bad("Select the correct item to update.");

        String title = text(input.title()), body = text(input.body()), url = text(input.previewUrl());
        if ((action == SHARE || action == ADD_STEP) != (title != null))
            throw bad("Provide a title for a new deliverable or handover item.");
        boolean written = switch (action) {
            case SHARE, REVISE, FEEDBACK, REQUEST_CHANGE, OFFER_CHANGE, WITHDRAW_CHANGE, ASK_AFTERCARE, ACK_AFTERCARE -> true;
            default -> false;
        };
        if (written != (body != null)) throw bad("Check the text for this action.");
        if (url != null) {
            if (action != SHARE && action != REVISE) throw bad("Only a deliverable can have a preview link.");
            try {
                var uri = new URI(url);
                if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null
                        || uri.getUserInfo() != null || uri.getPort() > 65535)
                    throw bad("Use an HTTPS preview link without sign-in details.");
            } catch (URISyntaxException invalid) {
                throw bad("Check the HTTPS preview link.");
            }
        }
        Integer price = null, days = null;
        if (action == OFFER_CHANGE) {
            if (input.price() == null || !input.price().matches("-?[0-9]{1,7}(\\.[0-9]{1,2})?")
                    || input.days() == null || !input.days().matches("-?[0-9]{1,4}"))
                throw bad("Enter both the GBP change and whole calendar days. Enter 0 for no change.");
            price = new BigDecimal(input.price()).movePointRight(2).intValueExact();
            days = Integer.valueOf(input.days());
        } else if (input.price() != null || input.days() != null) {
            throw bad("Only a change proposal can include a cost and schedule.");
        }
        return new Change(action, target, title, body, url, price, days);
    }

    static void validate(List<Entry> history, Change change) {
        Integer id = change.target();
        if (id == null) {
            if (change.action() == ASK_AFTERCARE && history.stream().anyMatch(entry ->
                    entry.change().action() == ASK_AFTERCARE && !has(history, entry.revision(), ACK_AFTERCARE)))
                throw conflict();
            return;
        }
        if (id < 1 || id > history.size()) throw conflict();
        var target = history.get(id - 1).change();
        switch (change.action()) {
            case FEEDBACK, APPROVE, REQUEST_CHANGE, REVISE -> {
                if ((target.action() != SHARE && target.action() != REVISE) || has(history, id, REVISE))
                    throw conflict();
                if (change.action() != REQUEST_CHANGE && change.action() != REVISE && has(history, id, APPROVE))
                    throw conflict();
                if (change.action() != FEEDBACK && history.stream().anyMatch(entry ->
                        entry.change().action() == REQUEST_CHANGE && id.equals(entry.change().target())
                                && open(history, entry.revision()))) throw conflict();
            }
            case OFFER_CHANGE, WITHDRAW_CHANGE -> {
                if (target.action() != REQUEST_CHANGE || has(history, id, OFFER_CHANGE) || !open(history, id))
                    throw conflict();
            }
            case ACCEPT_CHANGE, DECLINE_CHANGE -> {
                if (target.action() != OFFER_CHANGE || !open(history, target.target())) throw conflict();
            }
            case COMPLETE_STEP, REOPEN_STEP, RECEIVE_STEP -> {
                if (target.action() != ADD_STEP) throw conflict();
                var state = history.stream().filter(entry -> id.equals(entry.change().target()))
                        .map(entry -> entry.change().action()).reduce((a, b) -> b).orElse(ADD_STEP);
                boolean complete = state == COMPLETE_STEP || state == RECEIVE_STEP;
                if (change.action() == COMPLETE_STEP && complete || change.action() == REOPEN_STEP && !complete
                        || change.action() == RECEIVE_STEP && state != COMPLETE_STEP) throw conflict();
            }
            case ACK_AFTERCARE -> {
                if (target.action() != ASK_AFTERCARE || has(history, id, ACK_AFTERCARE)) throw conflict();
            }
            default -> throw conflict();
        }
    }

    private static boolean open(List<Entry> history, int request) {
        if (has(history, request, WITHDRAW_CHANGE)) return false;
        return history.stream().noneMatch(entry -> entry.change().action() == OFFER_CHANGE
                && Integer.valueOf(request).equals(entry.change().target())
                && (has(history, entry.revision(), ACCEPT_CHANGE) || has(history, entry.revision(), DECLINE_CHANGE)));
    }

    private static boolean has(List<Entry> history, int target, Action action) {
        return history.stream().anyMatch(entry -> entry.change().action() == action
                && Integer.valueOf(target).equals(entry.change().target()));
    }

    private static String text(String value) {
        if (value == null || value.isBlank()) return null;
        if (value.indexOf('\0') >= 0) throw bad("Remove unsupported characters.");
        return value.strip();
    }

    private static ResponseStatusException bad(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }
}
