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
        Files.createDirectories(target.getParent());Path temporary=Files.createTempFile(target.getParent(),"report-",".tmp");
        try(XWPFDocument doc=new XWPFDocument()) {
            addStyles(doc);
            para(doc,"知度课堂 · 学情监测",false,11);
            para(doc,"个人学情分析报告",true,24);
            para(doc,"学生："+task.get("studentName")+"    第 "+task.get("sequence")+" 次分析",false,12);
            para(doc,"分析周期："+task.get("startDate")+" — "+task.get("endDate"),false,11);
            para(doc,"生成时间："+DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm").withZone(ZoneId.of("Asia/Shanghai")).format(Instant.now())+"（北京时间）    数据来源："+source(text(task.get("source"))),false,10);
            para(doc,"一、核心结论",true,15);para(doc,text(report.get("summary")),false,11);
            Map<String,Object> metrics=(Map<String,Object>)report.get("metrics");
            XWPFTable table=doc.createTable(4,4);
            String[][] fields={{"课程数","courseCount","已完成课程","completedCourses"},{"平均进度","averageProgress","活跃学习天数","activeDays"},{"前台活跃分钟","studyMinutes","有效测验次数","assessmentCount"},{"平均测验成绩","averageScore","统计口径",""}};
            for(int i=0;i<fields.length;i++)for(int j=0;j<4;j++)table.getRow(i).getCell(j).setText(j%2==0?fields[i][j]:fields[i][j].isBlank()?"实际记录":metric(fields[i][j],metrics.get(fields[i][j])));
            formatTable(table,false);
            para(doc,"二、图形分析",true,15);
            image(doc,trend(report),"学习活动与测验趋势");
            para(doc,"图 1 · 仅绘制实际记录。左轴为已记录的前台活跃分钟；缺少时长时改用有效测验成绩（百分制）。空白日期不推算为零。",false,10);
            image(doc,completion(report),"课程完成情况");
            para(doc,"图 2 · 完成状态按课程进度统计，分母为本报告课程数；完成进度不等于知识掌握。",false,10);
            image(doc,courses(report),"各课程进度");
            para(doc,"图 3 · 各课程累计进度，展示最多 8 门；完整课程明细见下表。",false,10);
            XWPFTable detail=doc.createTable(1,3);detail.getRow(0).getCell(0).setText("课程");detail.getRow(0).getCell(1).setText("进度");detail.getRow(0).getCell(2).setText("来源");
            for(var c:maps(report.get("courses"))){var row=detail.createRow();row.getCell(0).setText(text(c.get("title")));row.getCell(1).setText(value(c.get("progressPercent"))+"%");row.getCell(2).setText(source(text(c.get("source"))));}
            formatTable(detail,true);
            para(doc,"三、学情诊断",true,15);paragraphs(doc,text(report.get("diagnosis")));
            for(var topic:maps(report.get("weakTopics")))para(doc,"待巩固："+topic.get("title")+" · "+("assessment_average".equals(topic.get("measurement"))?"上传测验平均得分比例 ":"相关题目正确率 ")+topic.get("accuracy")+"% · "+text(topic.get("reason")),false,11);
            para(doc,"四、下一步学习行动",true,15);paragraphs(doc,text(report.get("plan")));
            for(var item:maps(report.get("recommendations")))para(doc,"可用资源："+item.get("title")+"。"+item.get("reason"),false,11);
            para(doc,"五、数据范围与局限",true,15);
            for(Object note:(List<?>)report.getOrDefault("dataNotes",List.of()))para(doc,"• "+note,false,10);
            para(doc,"报告由数据整理、学情诊断、学习规划与报告核验任务连续生成。数值由系统统计，AI 负责解释与建议，教学判断请结合实际课程和教师反馈。",false,10);
            var section=doc.getDocument().getBody().addNewSectPr();
            var page=section.addNewPgSz();page.setW(BigInteger.valueOf(12240));page.setH(BigInteger.valueOf(15840));
            var margin=section.addNewPgMar();margin.setLeft(BigInteger.valueOf(900));margin.setRight(BigInteger.valueOf(900));margin.setTop(BigInteger.valueOf(900));margin.setBottom(BigInteger.valueOf(900));
            try(OutputStream out=Files.newOutputStream(temporary)){doc.write(out);}
            Files.move(temporary,target,StandardCopyOption.REPLACE_EXISTING);
        } finally {Files.deleteIfExists(temporary);}
    }
    private void image(XWPFDocument doc,BufferedImage chart,String description)throws Exception {
        ByteArrayOutputStream buffer=new ByteArrayOutputStream();ImageIO.write(chart,"png",buffer);
        XWPFParagraph paragraph=doc.createParagraph();paragraph.setSpacingAfter(80);paragraph.setKeepNext(true);
        paragraph.createRun().addPicture(new ByteArrayInputStream(buffer.toByteArray()),Document.PICTURE_TYPE_PNG,description+".png",Units.toEMU(450),Units.toEMU(chart.getHeight()*450.0/chart.getWidth()));
    }
    private BufferedImage canvas(String title,int height){BufferedImage image=new BufferedImage(1000,height,BufferedImage.TYPE_INT_RGB);Graphics2D g=image.createGraphics();g.setColor(Color.WHITE);g.fillRect(0,0,1000,height);quality(g);g.setColor(INK);g.setFont(new Font(font,Font.BOLD,24));g.drawString(title,35,38);g.dispose();return image;}
    private Graphics2D graphics(BufferedImage image){Graphics2D g=image.createGraphics();quality(g);g.setFont(new Font(font,Font.PLAIN,20));return g;}
    private void quality(Graphics2D g){g.setRenderingHint(RenderingHints.KEY_ANTIALIASING,RenderingHints.VALUE_ANTIALIAS_ON);g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING,RenderingHints.VALUE_TEXT_ANTIALIAS_ON);}
    BufferedImage trend(Map<String,Object> report){
        BufferedImage image=canvas("学习趋势",350);Graphics2D g=graphics(image);var rows=maps(report.get("trend"));
        boolean minutes=rows.stream().anyMatch(d->d.get("minutes")!=null);String key=minutes?"minutes":"score";
        var points=rows.stream().filter(d->d.get(key)!=null).toList();
        if(points.isEmpty()){empty(g,"暂无可绘制的每日学习时长或测验记录");g.dispose();return image;}
        double observed=points.stream().mapToDouble(d->decimal(d.get(key))).max().orElse(1);
        double max=Math.max(1,Math.ceil(observed*1.15/4)*4);if(!minutes)max=100;
        g.setColor(MUTED);g.drawString(minutes?"前台活跃分钟":"测验成绩（百分制）",50,75);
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
    private static void para(XWPFDocument doc,String value,boolean bold,int size){XWPFParagraph p=doc.createParagraph();p.setSpacingAfter(120);if(bold&&size>=15){p.setStyle(size>=20?"Title":"Heading1");p.setKeepNext(true);}XWPFRun r=p.createRun();r.setFontFamily("Microsoft YaHei");r.setFontFamily("Microsoft YaHei",XWPFRun.FontCharRange.eastAsia);r.setFontSize(size);r.setBold(bold);r.setColor(bold?"142D53":"253247");r.setText(value);}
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
