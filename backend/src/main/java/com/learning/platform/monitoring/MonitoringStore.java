package com.learning.platform.monitoring;

import static com.learning.platform.monitoring.MonitoringDataService.*;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.learning.platform.exception.BusinessException;
import java.util.*;
import javax.annotation.PostConstruct;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class MonitoringStore {
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    public MonitoringStore(JdbcTemplate jdbc,ObjectMapper json){this.jdbc=jdbc;this.json=json;}
    @PostConstruct public void schema(){
        jdbc.execute("create table if not exists monitoring_imports (id varchar(36) primary key,owner_id bigint not null,status varchar(20) not null,payload longtext not null,created_at timestamp not null default current_timestamp)");
        jdbc.execute("create table if not exists monitoring_tasks (id varchar(36) primary key,owner_id bigint not null,target_key varchar(200) not null,status varchar(20) not null,state_json longtext not null,snapshot_json longtext not null,created_at timestamp not null default current_timestamp,updated_at timestamp not null default current_timestamp)");
    }
    public String encode(Object value){try{return json.writeValueAsString(value);}catch(Exception e){throw new IllegalStateException("无法保存分析快照",e);}}
    public Map<String,Object> decode(Object value){try{return json.readValue(text(value),new TypeReference<LinkedHashMap<String,Object>>(){});}catch(Exception e){throw new IllegalStateException("分析快照无法读取",e);}}
    public Map<String,Object> imported(String id,long owner){var rows=jdbc.queryForList("select payload from monitoring_imports where id=? and owner_id=?",id,owner);if(rows.isEmpty())throw new BusinessException(404,"导入材料不存在或无权访问。");return decode(rows.get(0).get("payload"));}
    public List<Map<String,Object>> imports(long owner){return jdbc.queryForList("select payload from monitoring_imports where owner_id=? order by created_at desc limit 30",owner).stream().map(r->decode(r.get("payload"))).toList();}
    public void saveImport(long owner,Map<String,Object> payload){jdbc.update("insert into monitoring_imports(id,owner_id,status,payload) values(?,?,?,?)",payload.get("id"),owner,payload.get("status"),encode(payload));}
    public void confirm(long owner,Map<String,Object> payload){jdbc.update("update monitoring_imports set status=?,payload=? where id=? and owner_id=?",payload.get("status"),encode(payload),payload.get("id"),owner);}
    public Map<String,Object> task(String id,long owner){var rows=jdbc.queryForList("select state_json from monitoring_tasks where id=? and owner_id=?",id,owner);if(rows.isEmpty())throw new BusinessException(404,"分析报告不存在或无权访问。");return decode(rows.get(0).get("state_json"));}
    public Map<String,Object> snapshot(String id){var rows=jdbc.queryForList("select snapshot_json from monitoring_tasks where id=?",id);if(rows.isEmpty())throw new BusinessException(404,"分析任务不存在。");return decode(rows.get(0).get("snapshot_json"));}
    public List<Map<String,Object>> tasks(long owner){return jdbc.queryForList("select state_json from monitoring_tasks where owner_id=? order by created_at desc,id desc limit 50",owner).stream().map(r->decode(r.get("state_json"))).toList();}
    public List<Map<String,Object>> unfinished(){return jdbc.queryForList("select state_json from monitoring_tasks where status in ('queued','running')").stream().map(r->decode(r.get("state_json"))).toList();}
    public int sequence(long owner,String target){return jdbc.queryForObject("select count(*) from monitoring_tasks where owner_id=? and target_key=?",Integer.class,owner,target)+1;}
    public void create(long owner,String target,Map<String,Object> state,Map<String,Object> snapshot){jdbc.update("insert into monitoring_tasks(id,owner_id,target_key,status,state_json,snapshot_json) values(?,?,?,?,?,?)",state.get("id"),owner,target,state.get("status"),encode(state),encode(snapshot));}
    public void save(Map<String,Object> state){jdbc.update("update monitoring_tasks set status=?,state_json=?,updated_at=current_timestamp where id=?",state.get("status"),encode(state),state.get("id"));}
}
