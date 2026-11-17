package com.learning.platform.monitoring;

import static org.junit.jupiter.api.Assertions.*;
import com.learning.platform.exception.BusinessException;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.time.*;
import java.util.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

class MonitoringImportParserTest {
    MonitoringImportParser parser=new MonitoringImportParser();
    String day=LocalDate.now(ZoneId.of("Asia/Shanghai")).minusDays(1).toString();
    @Test void quotedCsvAndUtf8BomPreserveCourseNamesAndNormalizeScore(){
        String value="\uFEFF学生标识,学生姓名,课程,学习日期,学习分钟,进度,成绩,满分\r\nS1,小陈,\"Java,事务\","+day+",35,50%,8,10\r\n";
        var result=parser.parse(List.of(new MockMultipartFile("files","明细.csv","text/csv",value.getBytes(StandardCharsets.UTF_8))));
        var row=MonitoringDataService.maps(result.get("rows")).get(0);assertEquals("Java,事务",row.get("courseTitle"));assertEquals(80.0,row.get("score"));assertEquals(50.0,row.get("progress"));assertTrue((Boolean)result.get("canConfirm"));
    }
    @Test void excelAndWordAreParsedTogetherAsDataAndSupplementaryText()throws Exception {
        byte[] xlsx,docx;
        try(var book=new XSSFWorkbook();var out=new ByteArrayOutputStream()) {
            var sheet=book.createSheet();var header=sheet.createRow(0);String[] names={"学生标识","课程","学习日期","学习分钟"};for(int i=0;i<names.length;i++)header.createCell(i).setCellValue(names[i]);
            var row=sheet.createRow(1);row.createCell(0).setCellValue("S1");row.createCell(1).setCellValue("Java");row.createCell(2).setCellValue(day);row.createCell(3).setCellValue(15);book.write(out);xlsx=out.toByteArray();
        }
        try(var document=new XWPFDocument();var out=new ByteArrayOutputStream()){document.createParagraph().createRun().setText("学生能说明定义，但需要练习事务失败时的回滚处理。");document.write(out);docx=out.toByteArray();}
        var result=parser.parse(List.of(new MockMultipartFile("files","明细.xlsx","application/octet-stream",xlsx),new MockMultipartFile("files","评语.docx","application/octet-stream",docx)));
        assertEquals(1,MonitoringDataService.number(result.get("rowCount")));assertTrue(result.get("comments").toString().contains("回滚处理"));
    }
    @Test void malformedCsvUnknownFormatsAndFormulaCellsAreRejected()throws Exception {
        assertThrows(BusinessException.class,()->MonitoringImportParser.csv("a,b\n\"missing quote"));
        assertThrows(BusinessException.class,()->parser.parse(List.of(new MockMultipartFile("files","data.exe","application/octet-stream",new byte[]{1,2,3}))));
        try(var book=new XSSFWorkbook();var out=new ByteArrayOutputStream()){book.createSheet().createRow(0).createCell(0).setCellFormula("1+1");book.write(out);assertThrows(BusinessException.class,()->parser.parse(List.of(new MockMultipartFile("files","公式.xlsx","application/octet-stream",out.toByteArray()))));}
    }
    @Test void aRowWithoutAnyObservedMetricCannotEstablishStudyActivity(){
        var result=parser.parse(List.of(new MockMultipartFile("files","空明细.csv","text/csv",
            ("学生标识,课程,学习日期,学习分钟,进度,成绩\nS1,Java,"+day+",,,\n").getBytes(StandardCharsets.UTF_8))));
        assertFalse((Boolean)result.get("canConfirm"));
        assertEquals(0,MonitoringDataService.number(result.get("rowCount")));
        assertTrue(result.get("issues").toString().contains("至少填写"));
    }
}
