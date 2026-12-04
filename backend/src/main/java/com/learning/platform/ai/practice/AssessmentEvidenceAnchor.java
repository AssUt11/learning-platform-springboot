package com.learning.platform.ai.practice;

import com.learning.platform.exception.BusinessException;
import java.util.*;

/** Choose an answer from actual textbook words before asking the model for a question. */
final class AssessmentEvidenceAnchor {
    record Anchor(String phrase,String reference) {}
    private AssessmentEvidenceAnchor() {}
    static Anchor choose(String evidence,List<Map<String,Object>> previous,int variant){
        return choose(evidence, usedPhrases(previous), variant);
    }
    static Set<String> usedPhrases(List<Map<String,Object>> previous) {
        Set<String> used = new HashSet<>();
        for (var question : previous) {
            Object options = question.get("options"), answer = question.get("answer");
            if (options instanceof List<?> list && answer instanceof Number index && index.intValue() >= 0 && index.intValue() < list.size()) {
                used.add(normalize(String.valueOf(list.get(index.intValue()))));
            }
        }
        return used;
    }
    static Anchor choose(String evidence, Set<String> used, int variant) {
        List<Anchor> candidates=new ArrayList<>();
        for(String raw:evidence.split("(?<=[。！？!?])|\\n+")){
            String sentence=raw.trim();
            if(sentence.length()<8||sentence.length()>350||sentence.endsWith("？")||sentence.endsWith("?")||sentence.matches("^(?:#|【|\\d{4}|配套视频|学习目标|基础[：:]|巩固[：:]|进阶[：:]|流程图|完成建议|学习完成后|学习时先|阅读过程中|选择一个最小练习|本课程的文本学习|本节课程适合|第一阶段关注|第二阶段关注|第三阶段关注|不要急着|如果遇到陌生|把课程内容拆成|练习完成后|建议把完成度|如果只能跟着|再次复习时|这样系统后续).*"))continue;
            String[] clauses=sentence.split("[，；。]");
            for(String clause:clauses){
                for(String verb:List.of("用于","用来","描述","表示","使","决定","约束","保存","指向","需要","是")){
                    int position=clause.indexOf(verb);
                    if(position<2||position>45)continue;
                    String phrase=clause.substring(position+verb.length()).trim();
                    if(phrase.length()>=2&&phrase.length()<=100)candidates.add(new Anchor(phrase,sentence));
                }
            }
            if(candidates.stream().noneMatch(anchor->anchor.reference().equals(sentence))){
                String phrase=clauses[0].trim();
                if(phrase.length()>=4&&phrase.length()<=100)candidates.add(new Anchor(phrase,sentence));
            }
        }
        if(candidates.isEmpty())throw new BusinessException(409,"当前讲义片段缺少可核对的知识陈述，请教师补充讲解后再生成测试。");
        List<Anchor> fresh=candidates.stream().filter(anchor->!used.contains(normalize(anchor.phrase()))).toList();
        List<Anchor> pool=fresh.isEmpty()?candidates:fresh;
        return pool.get(Math.floorMod(variant,pool.size()));
    }
    static String normalize(String value){return value.replaceAll("\\s+","").replaceFirst("[。；;.!！?？]+$","");}
}
