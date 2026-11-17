package com.learning.platform.ai.practice;
import static org.junit.jupiter.api.Assertions.*;
import java.util.*;
import org.junit.jupiter.api.Test;
class AssessmentEvidenceAnchorTest {
    @Test void onlyUsesActualTextbookWordsAndSkipsAdministrativeCopy(){
        String evidence="【功能演示】此课程用于演示。\n配套视频为临时素材。\n多态使调用者以统一方式使用不同完成策略。\n接口描述调用者可依赖的行为。";
        var anchor=AssessmentEvidenceAnchor.choose(evidence,List.of(),0);
        assertTrue(evidence.contains(anchor.reference()));assertTrue(anchor.reference().contains(anchor.phrase()));
        assertFalse(anchor.reference().contains("演示"));assertFalse(anchor.reference().contains("临时素材"));
    }
    @Test void prefersAnAnswerNotAlreadyUsedInThisSet(){
        String evidence="事务用于保证一致性。索引用于加速查找。";
        var old=Map.<String,Object>of("options",List.of("保证一致性","甲","乙","丙"),"answer",0);
        assertEquals("加速查找",AssessmentEvidenceAnchor.choose(evidence,List.of(old),0).phrase());
    }
}
