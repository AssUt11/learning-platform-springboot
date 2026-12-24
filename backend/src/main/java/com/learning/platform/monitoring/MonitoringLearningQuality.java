package com.learning.platform.monitoring;

import static com.learning.platform.monitoring.MonitoringDataService.*;
import java.util.*;

/** Observable indicators, calculated from frozen records rather than model-assigned abilities. */
public final class MonitoringLearningQuality {
    private MonitoringLearningQuality() {}

    public static Map<String,Object> calculate(List<Double> scores, int questions, int answered, int correct,
            Map<String,List<Double>> topics, Integer observedDays, Integer activeDays) {
        double average=scores.stream().mapToDouble(Double::doubleValue).average().orElse(0);
        double deviation=Math.sqrt(scores.stream().mapToDouble(score->Math.pow(score-average,2)).average().orElse(0));
        long eligible=topics.values().stream().filter(values->values.size()>=3).count();
        long qualified=topics.values().stream().filter(values->values.size()>=3&&values.stream().mapToDouble(Double::doubleValue).average().orElse(0)>=80).count();
        long passed=scores.stream().filter(score->score>=80).count();
        return obj("version",1,"legacy",false,"assessmentCount",scores.size(),"passedAssessmentCount",passed,
            "questionCount",questions,"answeredCount",answered,"correctCount",correct,"topicCount",topics.size(),
            "eligibleTopicCount",eligible,"qualifiedTopicCount",qualified,"observedDays",observedDays,"activeObservedDays",activeDays,
            "dimensions",List.of(
                dimension("assessmentScore","测验得分",scores.isEmpty()?null:round(average),"分",scores.size()+" 次有效测验，按百分制成绩求平均。","有效测验总得分 ÷ 测验次数",scores.size()),
                dimension("questionAccuracy","答题正确率",questions==0?null:percent(correct,questions),"%","答对 "+correct+" / "+questions+" 题；未作答 "+(questions-answered)+" 题。","答对题数 ÷ 有效题数 × 100",questions),
                dimension("topicAttainment","知识点达标率",eligible==0?null:percent(qualified,eligible),"%","按来源课时归类："+qualified+" / "+eligible+" 项正确率达到 80%；每项至少 3 题，未达到题数要求的不参与。","达标知识项 ÷ 至少有 3 题的知识项 × 100",eligible),
                dimension("answerCompletion","作答完整度",questions==0?null:percent(answered,questions),"%","已作答 "+answered+" / "+questions+" 题，仅统计有逐题依据的已提交测验。","有效作答题数 ÷ 有效题数 × 100",questions),
                dimension("scoreStability","测验稳定度",scores.size()<3?null:round(Math.max(0,100-2*deviation)),"分",scores.size()<3?"至少完成 3 次有效测验后计算。":scores.size()+" 次测验的成绩标准差为 "+round(deviation)+"；分数越高表示波动越小，稳定不代表成绩优秀。","max(0, 100 − 2 × 成绩总体标准差)",scores.size()),
                dimension("learningActivity","学习活跃率",observedDays==null||observedDays<=0||activeDays==null?null:percent(activeDays,observedDays),"%",observedDays==null?"缺少平台采集起始日期，或本次仅使用上传材料。":"平台可观测的 "+observedDays+" 天中，"+activeDays+" 天有学习活动或测验提交；不评价采集启用前的日期。","有活动的可观测日期数 ÷ 可观测天数 × 100",observedDays==null?0:observedDays)
            ));
    }

    @SuppressWarnings("unchecked") public static Map<String,Object> forReport(Map<String,Object> report) {
        if(report.get("learningQuality") instanceof Map<?,?> saved && number(saved.get("version"))==1) return (Map<String,Object>)saved;
        Map<String,Object> metrics=report.get("metrics") instanceof Map<?,?> value?(Map<String,Object>)value:Map.of();
        Map<String,Object> fallback=calculate(List.of(),0,0,0,Map.of(),null,null);
        fallback.put("legacy",true);
        fallback.put("assessmentCount",metrics.get("assessmentCount"));
        for(String field:List.of("passedAssessmentCount","questionCount","answeredCount","correctCount","topicCount","eligibleTopicCount","qualifiedTopicCount")) fallback.put(field,null);
        if(metrics.get("averageScore") instanceof Number score && Double.isFinite(score.doubleValue()) && score.doubleValue()>=0 && score.doubleValue()<=100) {
            var first=maps(fallback.get("dimensions")).get(0);first.clear();first.putAll(dimension("assessmentScore","测验得分",score.doubleValue(),"分","历史报告保存的测验平均成绩。","沿用原报告的百分制平均成绩",number(metrics.get("assessmentCount"))));
        }
        // Old reports contain only weak items, so their subset cannot stand in for all questions.
        for(var dimension:maps(fallback.get("dimensions"))) if(dimension.get("value")==null) dimension.put("evidence","历史报告未保存这一维度的完整明细，重新分析后生成；不使用课程进度或部分错题估算。");
        return fallback;
    }

    private static double percent(long part,long total) { return round(Math.max(0,Math.min(100,part*100.0/total))); }
    private static Map<String,Object> dimension(String key,String label,Double value,String unit,String evidence,String formula,long sample) {
        return obj("key",key,"label",label,"value",value,"unit",unit,"status",value==null?"insufficient":"available","evidence",evidence,"formula",formula,"sampleSize",sample);
    }
}
