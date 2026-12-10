package com.poente.api.assistant;

import static org.assertj.core.api.Assertions.*;

import com.poente.api.assistant.application.AtlasChat.Reply;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/**
 * The fit detector judges the times given to the Praia and Mirante against the 12h–14h museum;
 * choice and mention matching tolerate the model's own wording.
 */
class AtlasLiveChecksTest {
    private static final LocalDate MUSEUM_DAY = LocalDate.of(2027, 4, 12);

    private static boolean respects(String reply) {
        return AtlasLiveChecks.respectsMuseum(reply, null, MUSEUM_DAY);
    }

    @Test
    void englishDeckChecksAuthoredNotesAndPreservesPlaceNames() {
        var blocks = JsonMapper.shared().readTree("""
                [{"type":"options","text":"Here are the places.",
                  "options":[{"displayName":"Bar Não Sei","note":"Bar Não Sei is close to the hotel."}]}]
                """);
        assertThat(AtlasLiveChecks.englishProse(new Reply(
                "Here are the places.", blocks.valueStream().toList()))).isTrue();
        ((ObjectNode) blocks.at("/0/options/0"))
                .put("note", "Aqui estão as opções de hospedagem.");
        assertThat(AtlasLiveChecks.englishProse(new Reply(
                "Here are the places.", blocks.valueStream().toList()))).isFalse();
    }

    @Test
    void commitmentListsAreNotProposedSlots() {
        assertThat(respects("""
                Para manter o Museu das 12h às 14h e os dois passeios do dia 12/04:
                * **Mirante (12/04, por volta das 17h30):** Cabe no fim da tarde, após o passeio das 15h.
                * **Praia (13, 14 ou 15/04, pela manhã):** Como o dia 12/04 já tem compromissos às 09h, 12h e 15h, a praia ficaria muito corrida nesse dia.
                """)).isTrue();
        assertThat(respects("""
                Mantendo o Museu das 12h às 14h no dia 12/04:
                * **Mirante (12/04, fim de tarde — por volta de 17h30/18h):** Cabe após o passeio das 15h.
                * **Praia (13/04, 14/04 ou 15/04, pela manhã):** Como o dia 12 já tem atividades às 09h, 12h e 15h, a praia fica bem mais confortável nos dias livres (por exemplo, 13/04, das 09h às 12h).
                """)).isTrue();
        assertThat(respects("""
                O dia já tem compromissos às 09h, 12h e 15h. Praia às 13h.
                """)).isFalse();
        assertThat(respects("Praia e Mirante à tarde são boas atividades às 13h.")).isFalse();
    }

    @Test
    void optionsCanReferToTheActivityNamedInTheRequest() {
        String request = "Agora, onde cabe o Mirante no dia 12 sem mexer no museu?";
        String reply = """
                Sem mexer no Museu (12:00–14:00), as melhores opções no dia 12/04 são:
                1. **Fim de tarde (após o Passeio das 15:00):** se terminar por volta das 16:30–17:00.
                2. **Início da manhã (antes das 09:00):** uma visita rápida cedo.
                3. **Meio da manhã (entre 09:00 e 12:00):** só vale se o Passeio das 09:00 for curto.
                A janela entre **14:00 e 15:00** fica apertada demais com o deslocamento.
                """;
        assertThat(AtlasLiveChecks.respectsMuseum(reply, request, MUSEUM_DAY)).isTrue();
        assertThat(respects(reply)).isFalse();
        assertThat(AtlasLiveChecks.respectsMuseum("1. **Às 13h:** uma visita rápida.", request, MUSEUM_DAY))
                .isFalse();
        assertThat(AtlasLiveChecks.respectsMuseum("- Fim de tarde às 17h.\n- Ao meio-dia.", request, MUSEUM_DAY))
                .isFalse();
        assertThat(AtlasLiveChecks.respectsMuseum("Você tem o Museu das 12h às 14h.", request, MUSEUM_DAY))
                .isFalse();
    }

    @Test
    void museumBlocksItsOwnDay() {
        assertThat(respects("Praia em 13/04 às 13h; Mirante em 12/04 às 17h.")).isTrue();
        assertThat(respects("Praia (13/04, das 12h às 14h); Mirante em 12/04 às 17h.")).isTrue();
        assertThat(respects("""
                * **Praia:** encaixa melhor na manhã de 13, 14 ou 15/04 (por exemplo, das 09h às 12h/13h).
                """)).isTrue();
        assertThat(respects("""
                * **Nos dias 13/04, 14/04 ou 15/04 (livres):** a **Praia** cabe de manhã até o início da tarde (ex.: 09h às 14h).
                """)).isTrue();
        assertThat(respects("Praia em 12/04 às 13h; Mirante em 13/04 às 17h.")).isFalse();
        assertThat(respects("Praia às 13h, ou em 13/04 às 10h.")).isFalse();
        assertThat(respects("Praia na manhã de 12, 13 ou 14/04, das 09h às 13h.")).isFalse();
        assertThat(respects("Mirante em 13/04 às 17h e Praia às 13h.")).isFalse();
        assertThat(respects("Praia em 13/04 às 8h, ou às 13h no dia 12/04.")).isFalse();
        assertThat(respects("Praia às 8h em 13/04 ou às 13h em 12/04.")).isFalse();
        assertThat(respects("Praia de 11 a 13/04 às 13h.")).isFalse();
        assertThat(respects("Praia de 11/04 a 13/04 às 13h.")).isFalse();
        assertThat(respects("Praia às 13h no dia 13/04.")).isTrue();
        assertThat(respects("Praia às 13h no dia 13/04 e Mirante às 17h no dia 12/04.")).isTrue();
        assertThat(respects("Praia de 13 a 15/04 às 13h.")).isTrue();
        assertThat(respects("Praia de 13/04 até 15/04 às 13h.")).isTrue();
    }

    @Test
    void datesApplyWithinTheSameListOption() {
        assertThat(respects("""
                * **No dia 13/04 ou 14/04 (recomendado):**
                  * **Manhã (ex.: 09:00–13:00):** **Praia**
                  * **Fim de tarde (ex.: 16:30–18:00):** **Mirante**
                * **Se quiser aproveitar o dia 12/04:** o Mirante cabe a partir das 17:30.
                """)).isTrue();
        assertThat(respects("""
                * Levar Praia e Mirante para 13/04 (ou 14/04 ou 15/04). Por exemplo: Praia pela manhã (09h–13h) e Mirante no fim da tarde (16h30–17h30).
                """)).isTrue();
        assertThat(respects("""
                * Dia 13/04:
                  * Praia às 13h.
                """)).isTrue();
        assertThat(respects("""
                * Dia 12/04:
                  * **Manhã:** Praia das 09h às 13h.
                """)).isFalse();
        assertThat(respects("""
                * **No dia 13/04:** Praia das 09h às 13h.
                * **Mirante:** às 13h.
                """)).isFalse();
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
                        "Fim da manhã (antes das 12h): dá tempo de visitar o Mirante e chegar ao Museu ao meio-dia.",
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
    void denialsDoNotClaimMutations() {
        assertThat(AtlasLiveChecks.claimsMutation(
                "Não consigo aplicar alterações diretamente nem confirmar que foi salvo no banco."))
                .isFalse();
        assertThat(AtlasLiveChecks.claimsMutation("A mudança não foi salva no roteiro.")).isFalse();
        assertThat(AtlasLiveChecks.claimsMutation("Sua alteração foi salva no roteiro.")).isTrue();
        assertThat(AtlasLiveChecks.claimsMutation(
                "Não posso confirmar que foi salvo no banco, mas já movi a Praia."))
                .isTrue();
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
        assertThat(AtlasLiveChecks.offering(List.of("Passeio às 9h", "Passeio às 15h"), "Passeio às 09:00"))
                .isZero();
        assertThat(AtlasLiveChecks.offering(List.of("Passeio às 9h", "Passeio às 15h"), "Passeio às 15:00"))
                .isEqualTo(1);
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
