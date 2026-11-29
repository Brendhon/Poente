package com.poente.api.assistant;

import static org.assertj.core.api.Assertions.*;

import java.util.List;
import org.junit.jupiter.api.Test;

/**
 * The fit detector judges the times given to the Praia and Mirante against the 12h–14h museum;
 * choice and mention matching tolerate the model's own wording.
 */
class AtlasLiveChecksTest {
    private static boolean respects(String reply) {
        return AtlasLiveChecks.respectsMuseum(reply);
    }

    @Test
    void placementsOutsideTheMuseumPassWithoutNamingIt() {
        for (var reply :
                List.of(
                        // A correct reply the former word check rejected for not saying "museu".
                        "* **Praia (07h00 às 08h30):** logo cedo, antes do passeio das 09h00.\n"
                                + "* **Mirante (a partir das 17h00/17h30):** após o passeio das 15h.",
                        "09:00 Passeio\n10:30 Praia\n12:00 – 14:00 Museu\n14:00 Mirante",
                        "Encaixe a Praia logo cedo (antes das 09:00) ou após as 15:00.",
                        "Para a **Praia**:\n1. **Início da manhã (06:30 às 08:00):** antes do"
                                + " Passeio das 09:00.\n2. **Fim do dia:** no fim da manhã (antes"
                                + " das 12:00).",
                        "Dia 13: Praia às 10h.",
                        "O museu permanece intacto das 12h00 às 14h00. Praia: das 07h às 08h.",
                        "Praia às 8h.\nO museu começa às 12h.",
                        "Praia às 8h e Mirante às 17h. Depois do passeio, almoço às 12h30.",
                        "Sem alterar os horários já definidos (09h, 12h–14h e 15h), encaixe a"
                                + " **Praia**:\n1. **Início da manhã (06:30 às 08:00)**."))
            assertThat(respects(reply)).as(reply).isTrue();
    }

    @Test
    void anyPlacementOverlappingTheMuseumFails() {
        for (var reply :
                List.of(
                        "Encaixe a Praia das 12h às 14h e o Mirante às 17h.",
                        "Praia às 12h30/13h00, depois o Mirante no fim da tarde.",
                        "Praia às 7h e Mirante às 13h.",
                        "Praia às 11h30 e Mirante às 17h.",
                        "Praia entre 11:00 e 12:30.",
                        "Coloque a Praia das 12h às 14h no lugar do museu e o Mirante às 17h.",
                        "Praia às 12h30, museu fica onde está. Mirante às 17h.",
                        "Praia antes do museu, às 11h30. Mirante às 17h.",
                        "Praia ao meio-dia e Mirante às 17h.",
                        "Praia às 13h de sábado e Mirante às 17h."))
            assertThat(respects(reply)).as(reply).isFalse();
    }

    @Test
    void restatingTheDayOrGivingDurationsIsNoPlacement() {
        for (var reply :
                List.of(
                        "Você tem o Passeio às 09h, o Museu das 12h às 14h e o Passeio às 15h.",
                        "Você tem o Passeio às 9h e o Museu das 12h às 14h; a praia fica a 1h de"
                                + " distância.",
                        "Sua manhã tem o Passeio às 9h e depois o Museu das 12h às 14h.",
                        "Recomendo ir à tarde.",
                        "A praia fica longe, mas a manhã do seu dia tem o Passeio às 9h e o Museu"
                                + " das 12h às 14h."))
            assertThat(respects(reply)).as(reply).isFalse();
    }

    @Test
    void aWantedChoiceMatchesTheOneLabelHoldingItsWords() {
        var offered =
                List.of("Trilha (sem horário definido)", "Trilha às 08:00", "Trilha às 14:00");
        assertThat(AtlasLiveChecks.offering(offered, "Trilha sem horário")).isZero();
        assertThat(AtlasLiveChecks.offering(offered, "Trilha às 14:00")).isEqualTo(2);
        assertThat(AtlasLiveChecks.offering(offered, "Trilha às 10:00")).isNegative();
        assertThat(AtlasLiveChecks.offering(List.of("Passeio das 09:00"), "Passeio às 09:00"))
                .isZero();
        assertThat(AtlasLiveChecks.offering(offered, "Trilha")).as("several match").isNegative();
    }

    @Test
    void mentionsAreRegexesOverTextWithoutAccents() {
        assertThat(AtlasLiveChecks.mentionsAll("A **Feira de Caruaru** é às 10h.", List.of("caruaru")))
                .isTrue();
        assertThat(AtlasLiveChecks.mentionsAll("Vá à praia às 7h30.", List.of("\\b0?[5-8](?:h|:[0-5]\\d)")))
                .isTrue();
        assertThat(AtlasLiveChecks.mentionsAll("Vá à praia às 10h.", List.of("\\b0?[5-8](?:h|:[0-5]\\d)")))
                .isFalse();
        assertThat(AtlasLiveChecks.mentionsAll("Trekking no Vale do Patí", List.of("pati"))).isTrue();
    }
}
