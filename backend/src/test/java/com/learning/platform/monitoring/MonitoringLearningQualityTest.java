package com.learning.platform.monitoring;

import static com.learning.platform.monitoring.MonitoringDataService.*;
import static org.junit.jupiter.api.Assertions.*;
import java.util.*;
import org.junit.jupiter.api.Test;

class MonitoringLearningQualityTest {
    Map<String,Object> dimension(Map<String,Object> quality,String key) { return maps(quality.get("dimensions")).stream().filter(d->key.equals(d.get("key"))).findFirst().orElseThrow(); }

    @Test void indicatorsComeFromAnswersScoresAndObservedDays() {
        var quality=MonitoringLearningQuality.calculate(List.of(40.0,80.0,100.0),10,8,7,Map.of("事务",List.of(100.0,0.0,100.0,100.0),"索引",List.of(100.0,100.0,100.0),"题量不足",List.of(100.0)),7,4);
        assertEquals(73.3,decimal(dimension(quality,"assessmentScore").get("value")));
        assertEquals(70.0,decimal(dimension(quality,"questionAccuracy").get("value")));
        assertEquals(50.0,decimal(dimension(quality,"topicAttainment").get("value")));
        assertEquals(80.0,decimal(dimension(quality,"answerCompletion").get("value")));
        assertEquals(50.1,decimal(dimension(quality,"scoreStability").get("value")));
        assertEquals(57.1,decimal(dimension(quality,"learningActivity").get("value")));
        assertEquals(2,number(quality.get("passedAssessmentCount")));
        assertTrue(text(dimension(quality,"topicAttainment").get("evidence")).contains("至少 3 题"));
    }

    @Test void absenceAndSmallSamplesStayUnknownButRealZeroStaysZero() {
        var empty=MonitoringLearningQuality.calculate(List.of(),0,0,0,Map.of(),null,null);
        assertTrue(maps(empty.get("dimensions")).stream().allMatch(d->d.get("value")==null));
        var small=MonitoringLearningQuality.calculate(List.of(0.0),2,2,0,Map.of("循环",List.of(0.0,0.0)),7,0);
        assertEquals(0.0,decimal(dimension(small,"questionAccuracy").get("value")));
        assertEquals(0.0,decimal(dimension(small,"learningActivity").get("value")));
        assertNull(dimension(small,"topicAttainment").get("value"));assertNull(dimension(small,"scoreStability").get("value"));
        var stable=MonitoringLearningQuality.calculate(List.of(0.0,0.0,0.0),3,3,0,Map.of(),null,null);
        assertEquals(100.0,decimal(dimension(stable,"scoreStability").get("value")));
        assertTrue(text(dimension(stable,"scoreStability").get("evidence")).contains("不代表成绩优秀"));
    }

    @Test void legacyWeakItemSubsetAndCourseCompletionDoNotBecomeMasteryScores() {
        var legacy=obj("metrics",obj("averageScore",84.6,"assessmentCount",5,"averageProgress",100),"weakTopics",List.of(obj("accuracy",33.3,"questionCount",6)));
        var quality=MonitoringLearningQuality.forReport(legacy);
        assertEquals(Boolean.TRUE,quality.get("legacy"));
        assertEquals(84.6,decimal(dimension(quality,"assessmentScore").get("value")));
        assertNull(quality.get("questionCount"));
        assertEquals(1,maps(quality.get("dimensions")).stream().filter(d->d.get("value")!=null).count());
    }
}
