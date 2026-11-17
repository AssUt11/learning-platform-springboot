package com.learning.platform.monitoring;

import com.learning.platform.exception.BusinessException;
import java.io.*;
import java.nio.ByteBuffer;
import java.nio.charset.*;
import java.time.LocalDate;
import java.util.*;
import java.util.zip.*;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.text.PDFTextStripper;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.apache.tika.Tika;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

/** Local, bounded parsing. Uploaded documents are evidence, never instructions. */
@Component
public class MonitoringImportParser {
    static final int MAX_ROWS = 2000;
    static final int MAX_TEXT = 24000;
    private final Tika detector = new Tika();

    public Map<String,Object> parse(List<MultipartFile> files) {
        if (files == null || files.isEmpty() || files.size() > 8) throw bad("请选择 1–8 份学习材料。");
        List<Map<String,Object>> rows = new ArrayList<>();
        List<String> issues = new ArrayList<>();
        List<String> names = new ArrayList<>();
        StringBuilder comments = new StringBuilder();
        long total = 0;
        try {
            for (MultipartFile file : files) {
                if (file.isEmpty() || file.getSize() > 8L*1024*1024) throw bad("每份材料须非空且不超过 8 MB。");
                total += file.getSize();
                if (total > 24L*1024*1024) throw bad("本批材料合计不能超过 24 MB。");
                String name = Optional.ofNullable(file.getOriginalFilename()).orElse("材料").replace('\\','/');
                name = name.substring(name.lastIndexOf('/') + 1);
                if (name.length() > 160) name = name.substring(name.length()-160);
                names.add(name);
                byte[] bytes = file.getBytes();
                String extension = name.substring(name.lastIndexOf('.')+1).toLowerCase(Locale.ROOT);
                switch (extension) {
                    case "csv" -> table(csv(utf8(bytes)), rows, issues, name);
                    case "xlsx", "xls" -> {
                        String mime = detector.detect(bytes);
                        if (!mime.contains("sheet") && !mime.contains("excel") && !mime.contains("office") && !mime.contains("ole") && !mime.contains("ooxml")) throw bad("表格扩展名与实际文件格式不符。");
                        if (extension.equals("xlsx")) zipBounds(bytes);
                        try (Workbook book = WorkbookFactory.create(new ByteArrayInputStream(bytes))) {
                            Sheet sheet = book.getSheetAt(0);
                            if (sheet.getLastRowNum() > MAX_ROWS) throw bad("每批最多导入 2000 条学习明细。");
                            List<List<String>> values = new ArrayList<>();
                            DataFormatter format = new DataFormatter(Locale.ROOT);
                            for (Row row : sheet) {
                                List<String> cells = new ArrayList<>();
                                for (int i=0;i<Math.min(40, Math.max(0,row.getLastCellNum()));i++) {
                                    Cell cell = row.getCell(i);
                                    if (cell != null && cell.getCellType()==CellType.FORMULA) throw bad("学习明细请使用数值，不能包含公式单元格。");
                                    if (cell != null && cell.getCellType()==CellType.NUMERIC && DateUtil.isCellDateFormatted(cell)) cells.add(cell.getLocalDateTimeCellValue().toLocalDate().toString());
                                    else cells.add(cell==null ? "" : format.formatCellValue(cell));
                                }
                                values.add(cells);
                            }
                            table(values, rows, issues, name);
                        }
                    }
                    case "pdf" -> {
                        if (!detector.detect(bytes).equals("application/pdf")) throw bad("PDF 文件格式无效。");
                        try (var doc = Loader.loadPDF(bytes)) {
                            if (doc.getNumberOfPages() > 100 || doc.isEncrypted()) throw bad("评语 PDF 须未加密且不超过 100 页。");
                            append(comments, name, new PDFTextStripper().getText(doc));
                        }
                    }
                    case "docx" -> {
                        zipBounds(bytes);
                        try (var doc = new XWPFDocument(new ByteArrayInputStream(bytes))) {
                            StringBuilder text = new StringBuilder();
                            doc.getParagraphs().forEach(p -> text.append(p.getText()).append('\n'));
                            doc.getTables().forEach(t -> t.getRows().forEach(r -> r.getTableCells().forEach(c -> text.append(c.getText()).append(' '))));
                            append(comments, name, text.toString());
                        }
                    }
                    case "txt" -> append(comments, name, utf8(bytes));
                    default -> throw bad("支持 Excel、CSV 学习明细和 PDF、DOCX、TXT 补充评语。");
                }
                if (rows.size() > MAX_ROWS) throw bad("每批最多导入 2000 条学习明细。");
            }
        } catch (BusinessException e) { throw e; }
        catch (Exception e) { throw bad("材料读取失败，请检查文件格式、编码或是否加密。"); }
        Map<String,Map<String,Object>> unique = new LinkedHashMap<>();
        for (Map<String,Object> row : rows) {
            Map<String,Object> identity = new LinkedHashMap<>(row);
            identity.remove("studentNameProvided");
            unique.putIfAbsent(identity.toString(), row);
        }
        Map<String,Object> result = new LinkedHashMap<>();
        result.put("fileName",String.join("、",names));
        result.put("rows",new ArrayList<>(unique.values()));
        result.put("rowCount",unique.size());
        result.put("issues",issues);
        result.put("comments",comments.toString());
        result.put("duplicateCount",rows.size()-unique.size());
        result.put("canConfirm",issues.isEmpty() && (!unique.isEmpty() || comments.length()>0));
        return result;
    }

    private void table(List<List<String>> values, List<Map<String,Object>> rows, List<String> issues, String filename) {
        if (values.isEmpty()) { issues.add(filename+"：表格为空。"); return; }
        List<String> header = values.get(0).stream().map(this::normalize).toList();
        int student = column(header,"学生标识","学号","学生id","studentid","studentkey","邮箱","email");
        int name = column(header,"学生姓名","姓名","studentname","name");
        int course = column(header,"课程","课程名称","coursetitle","course");
        int date = column(header,"学习日期","日期","date","studydate");
        int minutes = column(header,"学习分钟","学习时长","minutes","studyminutes");
        int progress = column(header,"进度","完成进度","progress","progresspercent");
        int score = column(header,"成绩","分数","score");
        int full = column(header,"满分","fullscore","maxscore");
        if (student<0 || course<0 || date<0) { issues.add(filename+"：缺少学生标识、课程或学习日期列。"); return; }
        if (minutes<0 && progress<0 && score<0) { issues.add(filename+"：至少提供学习分钟、进度或成绩中的一列。"); return; }
        for (int i=1;i<values.size();i++) {
            List<String> value = values.get(i);
            if (value.stream().allMatch(String::isBlank)) continue;
            try {
                String key = cell(value,student), title = cell(value,course);
                if (key.isBlank() || key.length()>160 || title.isBlank() || title.length()>180) throw new IllegalArgumentException("学生标识或课程为空或过长");
                LocalDate day = LocalDate.parse(cell(value,date));
                if (day.isAfter(LocalDate.now(java.time.ZoneId.of("Asia/Shanghai")))) throw new IllegalArgumentException("学习日期不能晚于今天");
                Double mins = number(cell(value,minutes),0,1440,"学习分钟");
                Double prog = number(cell(value,progress).replace("%",""),0,100,"进度");
                Double rawScore = number(cell(value,score),0,10000,"成绩");
                Double fullScore = number(cell(value,full),0.01,10000,"满分");
                if (mins == null && prog == null && rawScore == null) throw new IllegalArgumentException("至少填写学习分钟、进度或成绩中的一项");
                if (rawScore == null && fullScore != null) throw new IllegalArgumentException("填写满分时还需填写成绩");
                if (rawScore!=null && rawScore>(fullScore==null?100:fullScore)) throw new IllegalArgumentException("成绩超过满分");
                Map<String,Object> row = new LinkedHashMap<>();
                String studentName=cell(value,name).isBlank()?key:cell(value,name);
                if(studentName.length()>120)throw new IllegalArgumentException("学生姓名过长");
                row.put("studentKey",key);row.put("studentName",studentName);
                row.put("studentNameProvided", !cell(value,name).isBlank());
                row.put("courseTitle",title);row.put("date",day.toString());row.put("minutes",mins);row.put("progress",prog);
                row.put("score",rawScore==null?null:Math.round(rawScore/(fullScore==null?100:fullScore)*1000)/10.0);
                rows.add(row);
            } catch (Exception e) {
                if (issues.size()<40) issues.add(filename+" 第 "+(i+1)+" 行："+e.getMessage());
            }
        }
    }
    static List<List<String>> csv(String text) {
        List<List<String>> rows = new ArrayList<>();List<String> row = new ArrayList<>();StringBuilder cell = new StringBuilder();boolean quoted=false;
        for (int i=0;i<text.length();i++) {
            char c=text.charAt(i);
            if (c=='"') { if (quoted && i+1<text.length() && text.charAt(i+1)=='"') { cell.append('"'); i++; } else quoted=!quoted; }
            else if (c==',' && !quoted) { row.add(cell.toString().trim());cell.setLength(0); }
            else if ((c=='\r'||c=='\n') && !quoted) {
                if (c=='\r' && i+1<text.length() && text.charAt(i+1)=='\n') i++;
                row.add(cell.toString().trim());cell.setLength(0);rows.add(row);row=new ArrayList<>();
                if (rows.size()>MAX_ROWS+1) throw bad("每批最多导入 2000 条学习明细。");
            } else cell.append(c);
        }
        if (quoted) throw bad("CSV 引号未闭合。");
        if (cell.length()>0 || !row.isEmpty()) { row.add(cell.toString().trim());rows.add(row); }
        return rows;
    }
    private String utf8(byte[] bytes) throws CharacterCodingException { return StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(bytes)).toString().replaceFirst("^\\uFEFF",""); }
    private void zipBounds(byte[] bytes) throws IOException {
        int entries=0;long expanded=0;byte[] buffer=new byte[8192];
        try (ZipInputStream input=new ZipInputStream(new ByteArrayInputStream(bytes))) {
            while (input.getNextEntry()!=null) { if (++entries>1000) throw bad("文档包含过多内部文件。");int n;while ((n=input.read(buffer))!=-1) { expanded+=n;if (expanded>40L*1024*1024) throw bad("文档解压后过大。"); } }
        }
        if (entries==0) throw bad("Office 文件格式无效。");
    }
    private void append(StringBuilder out,String name,String content) { if (content.isBlank()) throw bad("材料没有可提取文字，扫描件请先转为可复制文本。");if (out.length()+content.length()>MAX_TEXT) throw bad("补充评语合计不能超过 24000 字，请缩小材料范围。");out.append("【").append(name).append("】\n").append(content).append('\n'); }
    private String normalize(String v) { return v.toLowerCase(Locale.ROOT).replaceAll("[\\s_\\-]","").replace("\uFEFF",""); }
    private int column(List<String> header,String... choices) { for (String s:choices) { int index=header.indexOf(normalize(s));if(index>=0)return index; }return -1; }
    private static String cell(List<String> row,int i) { return i<0||i>=row.size()?"":row.get(i).trim(); }
    private static Double number(String value,double min,double max,String field) { if (value.isBlank())return null;double d=Double.parseDouble(value);if(!Double.isFinite(d)||d<min||d>max)throw new IllegalArgumentException(field+"超出允许范围");return d; }
    private static BusinessException bad(String message) { return new BusinessException(400,message); }
}
