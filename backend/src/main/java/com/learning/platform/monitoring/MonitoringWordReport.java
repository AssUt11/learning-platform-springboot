package com.learning.platform.monitoring;

import static com.learning.platform.monitoring.MonitoringDataService.*;
import java.awt.*;
import java.awt.geom.*;
import java.awt.image.BufferedImage;
import java.io.*;
import java.nio.file.*;
import java.time.LocalDate;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.math.BigInteger;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.List;
import javax.imageio.ImageIO;
import org.apache.poi.util.Units;
import org.apache.poi.xwpf.usermodel.*;
import org.openxmlformats.schemas.wordprocessingml.x2006.main.CTStyle;
import org.openxmlformats.schemas.wordprocessingml.x2006.main.STStyleType;
import org.springframework.stereotype.Component;

/** Charts and narrative share the frozen report data used by the web page. */
@Component
public class MonitoringWordReport {
    private static final Color BLUE=new Color(37,99,235),INK=new Color(20,45,83),MUTED=new Color(94,113,139),GRID=new Color(225,231,239);
    private final String font;
    public MonitoringWordReport(){
        Set<String> available=Set.of(GraphicsEnvironment.getLocalGraphicsEnvironment().getAvailableFontFamilyNames());
        font=List.of("Microsoft YaHei","Noto Sans CJK SC","WenQuanYi Zen Hei","SimHei","SansSerif").stream().filter(available::contains).findFirst().orElse("SansSerif");
    }
    public void write(Map<String,Object> task,Map<String,Object> report,Path target)throws Exception {
        if ("statistics".equals(task.get("analysisMode"))) { writeChartReport(task,report,target); return; }
        Files.createDirectories(target.getParent());Path temporary=Files.createTempFile(target.getParent(),"report-",".tmp");
        try(XWPFDocument doc=new XWPFDocument()) {
            addStyles(doc);
            para(doc,"知度课堂 · 学情监测",false,11);
            para(doc,"个人学情分析报告",true,24);
            para(doc,"学生："+task.get("studentName")+("statistics".equals(task.get("analysisMode"))?"    学习记录分析":"    第 "+task.get("sequence")+" 次分析"),false,12);
            para(doc,"分析周期："+task.get("startDate")+" — "+task.get("endDate"),false,11);
            para(doc,"生成时间："+DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm").withZone(ZoneId.of("Asia/Shanghai")).format(Instant.now())+"（北京时间）    数据来源："+source(text(task.get("source"))),false,10);
            para(doc,"一、学情结论",true,15);paragraphs(doc,text(report.get("conclusion")).isBlank()?text(report.get("summary")):text(report.get("conclusion")));
            para(doc,"二、学习诊断与答题表现",true,15);paragraphs(doc,text(report.get("diagnosis")));
            for(var topic:maps(report.get("weakTopics")))para(doc,"待巩固："+topic.get("title")+"。"+("assessment_average".equals(topic.get("measurement"))?"上传测验平均得分比例 ":"相关题目正确率 ")+topic.get("accuracy")+"%。"+text(topic.get("reason")),false,11);
            para(doc,"三、学习安排与验证",true,15);paragraphs(doc,text(report.get("plan")));
            for(var item:maps(report.get("recommendations")))para(doc,"可用资源："+item.get("title")+"。"+item.get("reason"),false,11);
            para(doc,"四、学习表现六维分析",true,15);
            image(doc,radar(report),"六维学习表现雷达图",420);
            para(doc,"图 1：各轴范围为 0–100。缺失维度留空，不计算综合总分。测验稳定度衡量成绩波动，稳定不代表成绩优秀。",false,10);
            XWPFTable quality=doc.createTable(1,3);quality.getRow(0).getCell(0).setText("指标");quality.getRow(0).getCell(1).setText("结果");quality.getRow(0).getCell(2).setText("记录与计算口径");
            for(var dimension:maps(MonitoringLearningQuality.forReport(report).get("dimensions"))){var row=quality.createRow();row.getCell(0).setText(text(dimension.get("label")));row.getCell(1).setText(dimension.get("value")==null?"数据不足":value(dimension.get("value"))+text(dimension.get("unit")));row.getCell(2).setText(text(dimension.get("evidence"))+"\n"+text(dimension.get("formula")));}
            formatTable(quality,true);
            int[] qualityWidths={2000,1300,7140};var grid=quality.getCTTbl().getTblGrid();if(grid==null)grid=quality.getCTTbl().addNewTblGrid();while(grid.sizeOfGridColArray()>0)grid.removeGridCol(0);for(int width:qualityWidths)grid.addNewGridCol().setW(BigInteger.valueOf(width));for(var row:quality.getRows())for(int i=0;i<3;i++)row.getCell(i).setWidth(String.valueOf(qualityWidths[i]));quality.getRow(0).setRepeatHeader(true);
            para(doc,"五、趋势与课程辅助信息",true,15);
            Map<String,Object> metrics=(Map<String,Object>)report.get("metrics");
            XWPFTable table=doc.createTable(4,4);
            String[][] fields={{"课程数","courseCount","已完成课程","completedCourses"},{"平均进度","averageProgress","活跃学习天数","activeDays"},{"前台活跃分钟","studyMinutes","有效测验次数","assessmentCount"},{"平均测验成绩","averageScore","统计口径",""}};
            for(int i=0;i<fields.length;i++)for(int j=0;j<4;j++)table.getRow(i).getCell(j).setText(j%2==0?fields[i][j]:fields[i][j].isBlank()?"实际记录":metric(fields[i][j],metrics.get(fields[i][j])));
            formatTable(table,false);
            image(doc,trend(report,"minutes"),"学习时长趋势");
            para(doc,"图 2：学习时长单独按分钟展示，仅绘制实际记录，空白日期不推算为零。",false,10);
            image(doc,trend(report,"score"),"测验成绩趋势");
            para(doc,"图 3：测验成绩单独按百分制展示，纵轴固定为 0–100 分；没有成绩时留空，不使用学习时长代替。",false,10);
            image(doc,completion(report),"课程完成情况");
            para(doc,"图 4：完成状态按课程进度统计，分母为本报告课程数；完成进度不等于知识掌握。",false,10);
            image(doc,courses(report),"各课程进度");
            para(doc,"图 5：各课程累计进度，展示最多 8 门；完整课程明细见下表。",false,10);
            XWPFTable detail=doc.createTable(1,3);detail.getRow(0).getCell(0).setText("课程");detail.getRow(0).getCell(1).setText("进度");detail.getRow(0).getCell(2).setText("来源");
            for(var c:maps(report.get("courses"))){var row=detail.createRow();row.getCell(0).setText(text(c.get("title")));row.getCell(1).setText(value(c.get("progressPercent"))+"%");row.getCell(2).setText(source(text(c.get("source"))));}
            formatTable(detail,true);
            if(report.containsKey("timeBySubject")) {
                para(doc,"学习方向时长分布",true,14);
                var shares=maps(report.get("timeBySubject"));
                double totalSeconds=shares.stream().mapToDouble(row -> row.get("seconds") instanceof Number n?n.doubleValue():0).sum();
                if(totalSeconds<=0) para(doc,"本期暂无有效学习时长。",false,11);
                else {
                    var tableShares=doc.createTable(1,3);
                    tableShares.getRow(0).getCell(0).setText("学习方向");tableShares.getRow(0).getCell(1).setText("有效时长（分钟）");tableShares.getRow(0).getCell(2).setText("时长占比");
                    for(var share:shares){double seconds=((Number)share.get("seconds")).doubleValue();var row=tableShares.createRow();row.getCell(0).setText(text(share.get("name")));row.getCell(1).setText(String.format(Locale.ROOT,"%.1f",seconds/60));row.getCell(2).setText(String.format(Locale.ROOT,"%.1f%%",seconds/totalSeconds*100));}
                    formatTable(tableShares,true);
                }
            }
            para(doc,"六、数据范围与局限",true,15);
            for(Object note:(List<?>)report.getOrDefault("dataNotes",List.of()))para(doc,"• "+note,false,10);
            para(doc,"statistics".equals(task.get("analysisMode"))?"报告依据平台学习记录与统计规则生成，教学判断请结合实际课程和教师反馈。":"报告由数据整理、学情诊断、学习规划与报告核验任务连续生成。数值由系统统计，AI 负责解释与建议，教学判断请结合实际课程和教师反馈。",false,10);
            var section=doc.getDocument().getBody().addNewSectPr();
            var page=section.addNewPgSz();page.setW(BigInteger.valueOf(12240));page.setH(BigInteger.valueOf(15840));
            var margin=section.addNewPgMar();margin.setLeft(BigInteger.valueOf(900));margin.setRight(BigInteger.valueOf(900));margin.setTop(BigInteger.valueOf(900));margin.setBottom(BigInteger.valueOf(900));
            try(OutputStream out=Files.newOutputStream(temporary)){doc.write(out);}
            Files.move(temporary,target,StandardCopyOption.REPLACE_EXISTING);
        } finally {Files.deleteIfExists(temporary);}
    }
    @SuppressWarnings("unchecked")
    private void writeChartReport(Map<String,Object> task,Map<String,Object> original,Path target)throws Exception {
        var report=new LinkedHashMap<String,Object>(original);report.put("chartOnly",true);
        Files.createDirectories(target.getParent());Path temporary=Files.createTempFile(target.getParent(),"charts-",".tmp");
        try(XWPFDocument doc=new XWPFDocument()) {
            addStyles(doc);para(doc,"知度课堂 · 学习数据报告",true,24);
            para(doc,text(task.get("studentName"))+"    "+task.get("startDate")+" — "+task.get("endDate"),false,13);
            var metrics=(Map<String,Object>)report.get("metrics");
            var table=doc.createTable(2,4);
            String[] labels={"学习时长（分钟）","课时完成率","答题正确率","测验均分"};
            Object[] values={metrics.get("studyMinutes"),metrics.get("lessonCompletionRate"),metrics.get("questionAccuracy"),metrics.get("averageScore")};
            for(int i=0;i<4;i++){table.getRow(0).getCell(i).setText(labels[i]);table.getRow(1).getCell(i).setText(values[i]==null?"—":i==0?String.format(Locale.ROOT,"%.1f",decimal(values[i])):value(values[i])+(i==1||i==2?"%":" 分"));}
            formatTable(table,true);for(var row:table.getRows())for(var cell:row.getTableCells())for(var p:cell.getParagraphs())for(var run:p.getRuns())run.setFontSize(13);
            para(doc,"活跃 "+value(report.get("activeDays"))+" 天    有效测验 "+value(report.get("validQuizCount"))+" 次",false,12);
            para(doc,"答对 "+value(report.get("correctAnswers"))+" / "+value(report.get("answeredQuestions"))+" 题    累计完成 "+value(report.get("completedLessons"))+" / "+value(report.get("totalLessons"))+" 课时",false,12);
            image(doc,trend(report,"minutes"),"学习时长趋势");
            var recorded=maps(report.get("trend")).stream().filter(row->row.get("minutes") instanceof Number).toList();
            if(!recorded.isEmpty()){
                double mean=recorded.stream().mapToDouble(row->decimal(row.get("minutes"))).average().orElse(0);
                var peak=recorded.stream().max(Comparator.comparingDouble(row->decimal(row.get("minutes")))).orElseThrow();
                para(doc,String.format(Locale.ROOT,"记录日均 %.1f 分钟",mean)+(decimal(peak.get("minutes"))>0?String.format(Locale.ROOT,"    单日最高 %.1f 分钟（%s）",decimal(peak.get("minutes")),text(peak.get("date"))):""),false,12);
            }
            image(doc,radar(report),"六维学习数据",440);
            image(doc,trend(report,"score"),"测验均分趋势");
            image(doc,trend(report,"accuracy"),"答题正确率趋势");
            image(doc,weeklyStudy(report),"学习周期对比");
            image(doc,directionShare(report),"学习方向占比");
            try(OutputStream out=Files.newOutputStream(temporary)){doc.write(out);}
            Files.move(temporary,target,StandardCopyOption.REPLACE_EXISTING);
        } finally {Files.deleteIfExists(temporary);}
    }

    private BufferedImage weeklyStudy(Map<String,Object> report) {
        var days=maps(report.get("trend"));var totals=new ArrayList<Double>();var labels=new ArrayList<String>();
        for(int offset=0;offset<days.size();offset+=7){var slice=days.subList(offset,Math.min(offset+7,days.size()));var known=slice.stream().filter(day->day.get("minutes") instanceof Number).toList();totals.add(known.isEmpty()?null:known.stream().mapToDouble(day->decimal(day.get("minutes"))).sum());labels.add(text(slice.get(0).get("date")).substring(5)+"–"+text(slice.get(slice.size()-1).get("date")).substring(5));}
        BufferedImage image=canvas("学习周期对比（分钟）",370);Graphics2D g=graphics(image);
        double max=Math.max(4,Math.ceil(totals.stream().filter(Objects::nonNull).mapToDouble(Double::doubleValue).max().orElse(0)*1.1/4)*4);
        for(int i=0;i<=4;i++){int y=285-i*48;g.setColor(GRID);g.drawLine(80,y,950,y);g.setColor(MUTED);g.drawString(value(round(max*i/4)),22,y+6);}
        double span=870.0/Math.max(1,totals.size());
        for(int i=0;i<totals.size();i++){int x=(int)(80+span*(i+.5));Double total=totals.get(i);g.setColor(BLUE);if(total!=null){int h=(int)(192*total/max);g.fillRect(x-32,285-h,64,h);String label=String.format(Locale.ROOT,"%.1f",total);g.drawString(label,x-g.getFontMetrics().stringWidth(label)/2,275-h);}g.setColor(MUTED);String label=labels.get(i);g.drawString(label,x-g.getFontMetrics().stringWidth(label)/2,325);}
        g.dispose();return image;
    }

    private BufferedImage directionShare(Map<String,Object> report) {
        var rows=maps(report.get("timeBySubject")).stream().filter(row->decimal(row.get("seconds"))>0).toList();
        double total=rows.stream().mapToDouble(row->decimal(row.get("seconds"))).sum();
        BufferedImage image=canvas("学习方向占比",360);Graphics2D g=graphics(image);
        if(total<=0){empty(g,"暂无数据");g.dispose();return image;}
        var names=new ArrayList<String>();var values=new ArrayList<Double>();
        for(var row:rows.stream().limit(4).toList()){names.add(text(row.get("name")));values.add(decimal(row.get("seconds")));}
        if(rows.size()>4){names.add("其他方向");values.add(rows.stream().skip(4).mapToDouble(row->decimal(row.get("seconds"))).sum());}
        Color[] colors={BLUE,new Color(82,126,203),new Color(123,153,196),new Color(156,174,201),new Color(193,203,217)};
        double angle=90;
        for(int i=0;i<values.size();i++){double extent=-360*values.get(i)/total;g.setColor(colors[i]);g.fill(new Arc2D.Double(70,80,230,230,angle,extent,Arc2D.PIE));angle+=extent;}
        g.setColor(Color.WHITE);g.fillOval(84,94,202,202);g.setColor(INK);g.setFont(new Font(font,Font.PLAIN,29));String center=String.format(Locale.ROOT,"%.1f",total/60);g.drawString(center,185-g.getFontMetrics().stringWidth(center)/2,190);g.setFont(new Font(font,Font.PLAIN,22));g.drawString("分钟",163,223);
        for(int i=0;i<values.size();i++){int y=104+i*44;g.setColor(colors[i]);g.fillOval(390,y-12,10,10);g.setColor(INK);g.drawString(names.get(i),416,y);String label=String.format(Locale.ROOT,"%.1f%%",values.get(i)/total*100);g.drawString(label,920-g.getFontMetrics().stringWidth(label),y);}
        g.dispose();return image;
    }

    private void image(XWPFDocument doc,BufferedImage chart,String description)throws Exception {
        image(doc,chart,description,450);
    }
    private void image(XWPFDocument doc,BufferedImage chart,String description,double width)throws Exception {
        ByteArrayOutputStream buffer=new ByteArrayOutputStream();ImageIO.write(chart,"png",buffer);
        XWPFParagraph paragraph=doc.createParagraph();paragraph.setSpacingAfter(80);paragraph.setKeepNext(true);
        paragraph.createRun().addPicture(new ByteArrayInputStream(buffer.toByteArray()),Document.PICTURE_TYPE_PNG,description+".png",Units.toEMU(width),Units.toEMU(chart.getHeight()*width/chart.getWidth()));
    }
    private BufferedImage canvas(String title,int height){BufferedImage image=new BufferedImage(1000,height,BufferedImage.TYPE_INT_RGB);Graphics2D g=image.createGraphics();g.setColor(Color.WHITE);g.fillRect(0,0,1000,height);quality(g);g.setColor(INK);g.setFont(new Font(font,Font.BOLD,24));g.drawString(title,35,38);g.dispose();return image;}
    private Graphics2D graphics(BufferedImage image){Graphics2D g=image.createGraphics();quality(g);g.setFont(new Font(font,Font.PLAIN,20));return g;}
    private void quality(Graphics2D g){g.setRenderingHint(RenderingHints.KEY_ANTIALIASING,RenderingHints.VALUE_ANTIALIAS_ON);g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING,RenderingHints.VALUE_TEXT_ANTIALIAS_ON);}
    BufferedImage radar(Map<String,Object> report){
        BufferedImage image=canvas("学习表现六维分析",650);Graphics2D g=graphics(image);
        var dimensions=maps(MonitoringLearningQuality.forReport(report).get("dimensions"));
        int cx=500,cy=325;double radius=190;
        for(int ring=1;ring<=5;ring++){
            Path2D grid=new Path2D.Double();
            for(int i=0;i<6;i++){double angle=-Math.PI/2+i*Math.PI/3,x=cx+Math.cos(angle)*radius*ring/5,y=cy+Math.sin(angle)*radius*ring/5;if(i==0)grid.moveTo(x,y);else grid.lineTo(x,y);}
            grid.closePath();g.setColor(GRID);g.setStroke(new BasicStroke(1.5f));g.draw(grid);
            g.setFont(new Font(font,Font.PLAIN,15));g.setColor(MUTED);g.drawString(String.valueOf(ring*20),cx+7,(int)(cy-radius*ring/5)+5);
        }
        boolean complete=dimensions.stream().allMatch(d->d.get("value") instanceof Number);
        Point2D[] points=new Point2D[6];Path2D shape=new Path2D.Double();
        for(int i=0;i<6;i++){
            double angle=-Math.PI/2+i*Math.PI/3;
            g.setColor(GRID);g.draw(new Line2D.Double(cx,cy,cx+Math.cos(angle)*radius,cy+Math.sin(angle)*radius));
            var dimension=dimensions.get(i);
            if(dimension.get("value") instanceof Number value){double scale=Math.max(0,Math.min(100,value.doubleValue()))/100;points[i]=new Point2D.Double(cx+Math.cos(angle)*radius*scale,cy+Math.sin(angle)*radius*scale);if(i==0)shape.moveTo(points[i].getX(),points[i].getY());else if(complete)shape.lineTo(points[i].getX(),points[i].getY());}
        }
        g.setStroke(new BasicStroke(2.5f));
        if(complete){shape.closePath();g.setColor(new Color(37,99,235,24));g.fill(shape);g.setColor(BLUE);g.draw(shape);}
        else for(int i=0;i<6;i++)if(points[i]!=null&&points[(i+1)%6]!=null){g.setColor(BLUE);g.draw(new Line2D.Double(points[i],points[(i+1)%6]));}
        for(int i=0;i<6;i++){
            double angle=-Math.PI/2+i*Math.PI/3;int x=(int)(cx+Math.cos(angle)*radius*1.3),y=(int)(cy+Math.sin(angle)*radius*1.3);
            var dimension=dimensions.get(i);String label=text(dimension.get("label")),score=dimension.get("value")==null?(Boolean.TRUE.equals(report.get("chartOnly"))?"—":"数据不足"):value(dimension.get("value"))+text(dimension.get("unit"));
            g.setFont(new Font(font,Font.PLAIN,21));g.setColor(INK);int anchor=i==0||i==3?0:i<3?1:-1;
            int labelWidth=g.getFontMetrics().stringWidth(label);g.drawString(label,anchor==0?x-labelWidth/2:anchor<0?x-labelWidth:x,y-5);
            g.setFont(new Font(font,Font.PLAIN,19));g.setColor(points[i]==null?MUTED:BLUE);int scoreWidth=g.getFontMetrics().stringWidth(score);g.drawString(score,anchor==0?x-scoreWidth/2:anchor<0?x-scoreWidth:x,y+21);
            if(points[i]!=null){g.setColor(BLUE);g.fill(new Ellipse2D.Double(points[i].getX()-5,points[i].getY()-5,10,10));}
        }
        if(!Boolean.TRUE.equals(report.get("chartOnly"))){g.setFont(new Font(font,Font.PLAIN,19));g.setColor(MUTED);g.drawString("仅绘制有依据的指标，缺失维度留空，不计算综合总分。",180,625);}g.dispose();return image;
    }
    BufferedImage trend(Map<String,Object> report){ return trend(report,"score"); }
    BufferedImage trend(Map<String,Object> report,String key){
        boolean minutes="minutes".equals(key),accuracy="accuracy".equals(key);
        BufferedImage image=canvas(minutes?"学习时长趋势":accuracy?"答题正确率趋势":"测验成绩趋势",350);Graphics2D g=graphics(image);var rows=maps(report.get("trend"));
        var points=rows.stream().filter(d->d.get(key)!=null).toList();
        if(points.isEmpty()){empty(g,Boolean.TRUE.equals(report.get("chartOnly"))?"暂无数据":minutes?"暂无可绘制的每日学习时长记录":"暂无可绘制的测验成绩记录");g.dispose();return image;}
        double observed=points.stream().mapToDouble(d->decimal(d.get(key))).max().orElse(1);
        double max=Math.max(1,Math.ceil(observed*1.15/4)*4);if(!minutes)max=100;
        g.setColor(MUTED);g.drawString(minutes?"分钟":accuracy?"%":"分",50,75);
        for(int i=0;i<=4;i++){int y=285-i*47;g.setColor(GRID);g.drawLine(85,y,945,y);g.setColor(MUTED);g.drawString(String.valueOf(round(max*i/4)),25,y+6);}
        LocalDate first=LocalDate.parse(text(rows.get(0).get("date"))),last=LocalDate.parse(text(rows.get(rows.size()-1).get("date")));long span=Math.max(1,ChronoUnit.DAYS.between(first,last));
        Integer priorX=null,priorY=null;LocalDate priorDate=null;
        for(var point:points){LocalDate date=LocalDate.parse(text(point.get("date")));int x=first.equals(last)?515:85+(int)(860*ChronoUnit.DAYS.between(first,date)/span),y=285-(int)(188*decimal(point.get(key))/max);g.setColor(BLUE);g.setStroke(new BasicStroke(3));if(priorX!=null&&ChronoUnit.DAYS.between(priorDate,date)<=1)g.drawLine(priorX,priorY,x,y);g.fillOval(x-5,y-5,10,10);priorX=x;priorY=y;priorDate=date;}
        g.setColor(MUTED);
        if(first.equals(last))g.drawString(first.toString(),465,320);
        else {g.drawString(first.toString(),85,320);g.drawString(last.toString(),830,320);}
        g.dispose();return image;
    }
    BufferedImage completion(Map<String,Object> report){
        BufferedImage image=canvas("课程完成情况",330);Graphics2D g=graphics(image);var rows=maps(report.get("completion"));double total=rows.stream().mapToDouble(d->decimal(d.get("value"))).sum();
        if(total==0){empty(g,"暂无课程进度记录");g.dispose();return image;}
        Color[] colors={BLUE,new Color(194,65,12),new Color(210,219,231)};double angle=90;
        for(int i=0;i<rows.size();i++){var row=rows.get(i);double extent=-360*decimal(row.get("value"))/total;g.setColor(colors[i%3]);g.fill(new Arc2D.Double(90,70,220,220,angle,extent,Arc2D.PIE));angle+=extent;}
        g.setColor(Color.WHITE);g.fillOval(110,90,180,180);g.setColor(INK);g.setFont(new Font(font,Font.BOLD,30));String totalLabel=String.valueOf((int)total);g.drawString(totalLabel,200-g.getFontMetrics().stringWidth(totalLabel)/2,187);g.setFont(new Font(font,Font.PLAIN,18));
        for(int i=0;i<rows.size();i++){g.setColor(colors[i%3]);g.fillRect(420,105+i*55,18,18);g.setColor(INK);g.drawString(rows.get(i).get("name")+"  "+rows.get(i).get("value")+" 门",455,121+i*55);}g.dispose();return image;
    }
    BufferedImage courses(Map<String,Object> report){
        var rows=maps(report.get("courses")).stream().limit(8).toList();BufferedImage image=canvas("课程进度",rows.isEmpty()?200:75+rows.size()*48);Graphics2D g=graphics(image);
        if(rows.isEmpty()){empty(g,"暂无课程进度记录");g.dispose();return image;}
        for(int i=0;i<rows.size();i++){var row=rows.get(i);int y=78+i*48;String title=text(row.get("title"));if(title.length()>17)title=title.substring(0,16)+"…";g.setColor(INK);g.drawString(title,35,y+19);g.setColor(GRID);g.fillRect(385,y,490,23);g.setColor(BLUE);g.fillRect(385,y,(int)(490*decimal(row.get("progressPercent"))/100),23);g.setColor(INK);g.drawString(row.get("progressPercent")+"%",900,y+19);}g.dispose();return image;
    }
    private void empty(Graphics2D g,String value){g.setColor(MUTED);g.setFont(new Font(font,Font.PLAIN,20));g.drawString(value,90,155);}
    private static String value(Object v){return v==null?"暂无数据":text(v);}
    private static String metric(String key,Object value){return value(value)+(value==null?"":key.equals("averageProgress")?"%":key.equals("averageScore")?" 分":"");}
    private static String source(String value){return switch(value){case "platform"->"平台记录";case "upload"->"教师上传";case "combined"->"平台记录＋教师上传";default->value;};}
    private static void paragraphs(XWPFDocument doc,String value){for(String line:value.split("\\n+"))if(!line.isBlank())para(doc,line,false,11);}
    private static void para(XWPFDocument doc,String value,boolean bold,int size){XWPFParagraph p=doc.createParagraph();p.setSpacingAfter(120);p.getCTP().getPPr().addNewKeepLines().setVal(true);if(bold&&size>=15){p.setStyle(size>=20?"Title":"Heading1");p.setKeepNext(true);}XWPFRun r=p.createRun();r.setFontFamily("Microsoft YaHei");r.setFontFamily("Microsoft YaHei",XWPFRun.FontCharRange.eastAsia);r.setFontSize(size);r.setBold(bold);r.setColor(bold?"142D53":"253247");r.setText(value);}
    private static void addStyles(XWPFDocument doc){
        XWPFStyles styles=doc.createStyles();
        for(String[] definition:new String[][]{{"Title","Title","48"},{"Heading1","heading 1","30"}}){
            CTStyle style=CTStyle.Factory.newInstance();style.setStyleId(definition[0]);style.setType(STStyleType.PARAGRAPH);style.addNewName().setVal(definition[1]);
            var run=style.addNewRPr();run.addNewSz().setVal(new BigInteger(definition[2]));var fonts=run.addNewRFonts();fonts.setAscii("Microsoft YaHei");fonts.setHAnsi("Microsoft YaHei");fonts.setEastAsia("Microsoft YaHei");
            styles.addStyle(new XWPFStyle(style));
        }
    }
    private static void formatTable(XWPFTable table,boolean header){
        table.setWidth("100%");table.setCellMargins(100,120,100,120);
        for(int index=0;index<table.getRows().size();index++)for(XWPFTableCell cell:table.getRow(index).getTableCells())for(XWPFParagraph paragraph:cell.getParagraphs()){
            paragraph.setSpacingAfter(60);
            for(XWPFRun run:paragraph.getRuns()){run.setFontFamily("Microsoft YaHei");run.setFontFamily("Microsoft YaHei",XWPFRun.FontCharRange.eastAsia);run.setFontSize(10);run.setBold(header&&index==0);run.setColor("142D53");}
        }
    }
}
