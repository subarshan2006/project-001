package com.codelens.tracer;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class PartialCodeRecoveryTest {
  @Test
  void recoversMissingClosingBracesWithoutModifyingOriginal() {
    String incomplete =
        """
        public class Main {
            public static void main(String[] args) {
                int sum = 1 + 2;
                System.out.println(sum);
        """;
    var res = PartialCodeRecovery.recover(incomplete, null);
    assertTrue(res.canSimulate());
    assertTrue(res.recovered());
    assertEquals(incomplete, res.originalSource());
    assertTrue(res.simulatedSource().contains("}"));
    assertFalse(res.repairs().isEmpty());
  }

  @Test
  void wrapsStandaloneStatementsAndSupportsPrefixLineSimulation() {
    String snippet =
        """
        int a = 5;
        int b = 10;
        System.out.println(a + b);
        int c = a * b;
        """;
    var res = PartialCodeRecovery.recover(snippet, 3);
    assertTrue(res.canSimulate());
    assertTrue(res.simulatedSource().contains("public class Main"));
    assertFalse(res.simulatedSource().contains("int c ="));
  }

  @Test
  void rejectsUnfinishedExpressionsRatherThanInventingValues() {
    String broken =
        """
        public class Main {
            public static void main(String[] args) {
                int x = ;
            }
        }
        """;
    var res = PartialCodeRecovery.recover(broken, null);
    assertFalse(res.canSimulate());
    assertTrue(res.unrecoverableReason() != null && !res.unrecoverableReason().isBlank());
  }
}
