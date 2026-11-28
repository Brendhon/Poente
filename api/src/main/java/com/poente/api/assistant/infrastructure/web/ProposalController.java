package com.poente.api.assistant.infrastructure.web;

import com.poente.api.assistant.application.port.ProposalRepository;
import com.poente.api.assistant.application.port.ProposalRepository.Decision;
import com.poente.api.shared.security.AuthPrincipal;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/assistant/proposals/{id}")
public class ProposalController {
    private final ProposalRepository proposals;

    public ProposalController(ProposalRepository proposals) {
        this.proposals = proposals;
    }

    @io.swagger.v3.oas.annotations.Operation(
            summary = "Confirm or reject selected proposal items atomically",
            description =
                    "Send the displayed revision and a unique decisionId. A stale selection returns"
                        + " 409 with the revised proposal. Repeat an accepted request with the same"
                        + " decisionId to replay its receipt.")
    @PostMapping("/decisions")
    public ResponseEntity<?> decide(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id,
            @RequestBody Decision decision) {
        return apply(principal, id, decision, false);
    }

    @io.swagger.v3.oas.annotations.Operation(
            summary = "Confirm a dedicated trip deletion after reviewing its impact")
    @PostMapping("/confirm-trip-deletion")
    public ResponseEntity<?> delete(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id,
            @RequestBody Decision decision) {
        return apply(principal, id, decision, true);
    }

    private ResponseEntity<?> apply(AuthPrincipal p, UUID id, Decision d, boolean dedicated) {
        var result = proposals.decide(p, id, d, dedicated);
        return ResponseEntity.status(result.stale() ? 409 : 200).body(result.result());
    }
}
