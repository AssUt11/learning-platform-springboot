package com.learning.platform.monitoring;

import com.learning.platform.service.CurrentUserService;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.springframework.core.io.*;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/monitoring")
public class MonitoringController {
    private final CurrentUserService users;
    private final MonitoringService service;
    public MonitoringController(CurrentUserService users,MonitoringService service){this.users=users;this.service=service;}
    @GetMapping("/options") public Map<String,Object> options(@RequestHeader(value="Authorization",required=false)String auth){return service.options(users.requireLearner(auth));}
    @PostMapping("/imports") public Map<String,Object> preview(@RequestHeader(value="Authorization",required=false)String auth,@RequestParam(required=false)List<MultipartFile> files,@RequestParam(required=false)MultipartFile file,@RequestParam(required=false)String studentId){var list=new ArrayList<MultipartFile>();if(files!=null)list.addAll(files);if(file!=null)list.add(file);return service.preview(users.requireLearner(auth),list,studentId);}
    @PostMapping("/imports/{id}/confirm") public Map<String,Object> confirm(@RequestHeader(value="Authorization",required=false)String auth,@PathVariable String id){return service.confirm(users.requireLearner(auth),id);}
    @PostMapping("/tasks") public Map<String,Object> create(@RequestHeader(value="Authorization",required=false)String auth,@RequestBody Map<String,Object> body){return service.create(users.requireLearner(auth),body);}
    @GetMapping("/tasks") public Map<String,Object> history(@RequestHeader(value="Authorization",required=false)String auth){return Map.of("tasks",service.tasks(users.requireLearner(auth)));}
    @GetMapping("/tasks/{id}") public Map<String,Object> task(@RequestHeader(value="Authorization",required=false)String auth,@PathVariable String id){return service.task(users.requireLearner(auth),id);}
    @PostMapping("/tasks/{id}/retry") public Map<String,Object> retry(@RequestHeader(value="Authorization",required=false)String auth,@PathVariable String id){return service.retry(users.requireLearner(auth),id);}
    @GetMapping("/tasks/{id}/download") public ResponseEntity<Resource> download(@RequestHeader(value="Authorization",required=false)String auth,@PathVariable String id)throws java.io.IOException{
        var file=service.download(users.requireLearner(auth),id);return ResponseEntity.ok().contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.wordprocessingml.document")).header(HttpHeaders.CONTENT_DISPOSITION,ContentDisposition.attachment().filename("学情分析报告-"+id.substring(0,8)+".docx",StandardCharsets.UTF_8).build().toString()).header(HttpHeaders.CACHE_CONTROL,"no-store").contentLength(java.nio.file.Files.size(file)).body(new FileSystemResource(file));
    }
}
