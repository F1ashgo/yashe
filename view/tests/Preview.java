import com.yashe.YasheApplication;
import com.yashe.service.*;
import com.yashe.dto.*;
import org.springframework.boot.SpringApplication;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import java.nio.file.*;
import java.util.*;
// Standalone local demo. Run in an isolated folder containing v1.zip and v2.zip.
class Preview {
 static MockMultipartFile zip(int n)throws Exception{return new MockMultipartFile("file","project.zip","application/zip",Files.readAllBytes(Path.of("v"+n+".zip")));}
 public static void main(String[] args)throws Exception {
  var app=SpringApplication.run(YasheApplication.class,
      "--app.cors.allowed-origins=http://127.0.0.1:4183",
      "--server.port=18113",
      "--server.address=127.0.0.1",
      "--spring.datasource.url=jdbc:h2:mem:local13;MODE=MySQL;DB_CLOSE_DELAY=-1",
      "--spring.datasource.username=sa",
      "--spring.datasource.password=",
      "--spring.datasource.driver-class-name=org.h2.Driver",
      "--spring.sql.init.mode=always",
      "--spring.sql.init.schema-locations=classpath:schema-test.sql",
      "--jwt.secret="+UUID.randomUUID()+UUID.randomUUID(),
      "--app.tour-storage-dir="+Files.createTempDirectory("testplans"),
      "--app.turnstile.secret=");
  try {
   var db=app.getBean(JdbcTemplate.class);
   for(String role: List.of("admin","member"))db.update("insert into users(name,email,password,role,status,token_version) values(?,?,?,?,1,0)","本地示例",role+"@example.test",new BCryptPasswordEncoder().encode("local-review-13"),role);
   var tours=app.getBean(InteractiveTourService.class);
   var service=app.getBean(TourZipImportService.class);
   var shares=app.getBean(TourShareService.class);
   var initial=service.importZip(zip(1),2L,false,1L);
   if(!initial.valid())throw new Exception(initial.plans().toString());
   for(var t:initial.createdTours())tours.updateStatus(t.id(),1);
   var link=shares.upsertShareLink(1L,new TourShareLinkRequest(),1L);
   var notes=app.getBean(TourAnnotationService.class);
   for(int i=0;i<2;i++){
    var req=new TourAnnotationCreateRequest();
    req.setCategory("layout");req.setContent(i==0?"示例 · 请按 CAD 调整入户门。":"示例 · 请核对浴室门的开启方向。");
    req.setRoomKey("entry");req.setPovId("entry_pov");req.setPos(i==0?new double[]{1.43,1.2,0}:new double[]{1.3,1.2,1.65});
    req.setCameraPos(new double[]{2.65,1.55,1.22});req.setCameraTarget(req.getPos());
    var note=shares.createGuestAnnotation(link.shareToken(),1L,req,null);
    if(i==0){var reply=new TourAnnotationReviewRequest();reply.setStatus("resolved");reply.setAdminReply("示例 · 已调整门洞与鞋柜。");notes.review(note.annotation().id(),reply,1L);}
   }
   var release=new InteractiveTourService.Release(1L,1,tours.getAdminDetail(1L).draftKey(),"CAD");
   var result=service.stage(zip(2),2L,false,1L,Map.of("A",release));
   if(!result.valid())throw new Exception(result.plans().toString());
   tours.place(1L,1L,new InteractiveTourService.Pin(1,new double[]{1.58,1.2,0}));
   var staged=tours.place(1L,2L,new InteractiveTourService.Pin(1,new double[]{1.13,1.2,1.65}));
   tours.publishVersions(List.of(new InteractiveTourService.Release(1L,1,staged.draftKey(),"CAD 门窗修订 · 示例批注")),1L);
   Files.writeString(Path.of("local-url"),"http://127.0.0.1:4183/share/tour/"+link.shareToken());
   System.out.println("PREVIEW READY");
  }catch(Exception e){app.close();throw e;}
 }
}
