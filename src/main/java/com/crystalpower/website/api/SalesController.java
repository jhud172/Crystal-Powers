package com.crystalpower.website.api;

import com.crystalpower.website.repository.SalesRepository.FollowUp;
import com.crystalpower.website.repository.SalesRepository.Segment;
import com.crystalpower.website.service.SalesService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
public class SalesController {
    public record Review(@NotNull @Min(0) Integer expectedVersion, @NotNull String outcome,
                         LocalDate followUpOn, String lossReason) {}
    private final SalesService sales;
    public SalesController(SalesService sales) { this.sales = sales; }

    @GetMapping("/api/team/sales/requests/{id}")
    public FollowUp get(Authentication auth, @PathVariable UUID id) {
        return sales.get(auth, id);
    }

    @PutMapping("/api/team/sales/requests/{id}")
    public FollowUp review(Authentication auth, @PathVariable UUID id, @Valid @RequestBody Review input) {
        return sales.review(auth, id, input.expectedVersion(), input.outcome(), input.followUpOn(), input.lossReason());
    }

    @GetMapping("/api/team/sales/due")
    public SalesService.Agenda agenda(Authentication auth, @RequestParam(defaultValue = "false") boolean unreviewed,
                                      @RequestParam(defaultValue = "0") int page) {
        return sales.agenda(auth, unreviewed, page);
    }

    @GetMapping("/api/admin/sales/report")
    public List<Segment> report(Authentication auth) {
        return sales.report(auth);
    }
}
