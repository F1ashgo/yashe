package com.yashe.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import org.junit.jupiter.api.Test;

class TourConfigValidatorTest {
    private final ObjectMapper mapper = new ObjectMapper();
    private final TourConfigValidator validator = new TourConfigValidator();

    private List<String> validate(String json) throws Exception {
        return validator.validateStructure(mapper.readTree(json));
    }

    @Test
    void minimalConfigIsValid() throws Exception {
        assertThat(validate(TourTestFiles.MINIMAL_CONFIG)).isEmpty();
    }

    @Test
    void rejectsWrongVersionAndMissingRooms() throws Exception {
        List<String> errors = validate("{\"version\":2,\"povs\":{}}");
        assertThat(errors).anyMatch(e -> e.contains("version"));
        assertThat(errors).anyMatch(e -> e.contains("rooms"));
        assertThat(errors).anyMatch(e -> e.contains("至少需要一个视角"));
    }

    @Test
    void rejectsBrokenCrossReferences() throws Exception {
        String json = """
            {"version":1,
             "rooms":[{"key":"a","label":"A"}],
             "povs":{"a":[{"id":"p1","name":"P1","pos":[0,1,0],"target":[1,1,1]}],
                     "ghost":[{"id":"p2","name":"P2","pos":[0,1],"target":[1,1,1]}]},
             "hotspots":[{"povId":"nope","label":"X","pos":[0,0,0]}],
             "guidedTourSeq":["p1","missing"],
             "roomPhotos":[{"assetKey":"x.jpg","label":"x","room":"missing"}],
             "lighting":{"default":"noon"}}
            """;
        List<String> errors = validate(json);
        assertThat(errors).anyMatch(e -> e.contains("povs.ghost 对应的房间不存在"));
        assertThat(errors).anyMatch(e -> e.contains("povs.ghost[0].pos"));
        assertThat(errors).anyMatch(e -> e.contains("hotspots[0].povId"));
        assertThat(errors).anyMatch(e -> e.contains("guidedTourSeq[1]"));
        assertThat(errors).anyMatch(e -> e.contains("roomPhotos[0].room"));
        assertThat(errors).anyMatch(e -> e.contains("lighting.default"));
    }

    @Test
    void collectsImageReferences() throws Exception {
        JsonNode root = mapper.readTree("""
            {"roomPhotos":[{"assetKey":"a.jpg"}],
             "gallerySections":[{"title":"t","items":[{"assetKey":"b.jpg"},{"assetKey":"a.jpg"}]}]}
            """);
        assertThat(validator.collectImageAssetKeys(root)).containsExactly("a.jpg", "b.jpg");
    }

    @Test
    void validatesProceduralGeometryAndAnimationToggles() throws Exception {
        String ok = """
            {"version":1,
             "rooms":[{"key":"overview","label":"全景"}],
             "povs":{"overview":[{"id":"bird","name":"鸟瞰","pos":[5,9,12],"target":[1,0,3],"isBird":true}]},
             "toggles":[{"id":"doors","label":"房门开合","kind":"animation","defaultOn":true}],
             "geometry":{"units":"mm","ceilingHeight":2700,
               "shared":[{"type":"box","bounds":[0,0,1000,1000,0,100],"mat":"floorTile"},
                         {"type":"cyl","cx":500,"cd":500,"z1":0,"z2":400,"r":100,"mat":"walnut"}]}}
            """;
        assertThat(validate(ok)).isEmpty();
        assertThat(validator.hasProceduralGeometry(mapper.readTree(ok))).isTrue();

        String bad = """
            {"version":1,
             "rooms":[{"key":"overview","label":"全景"}],
             "povs":{"overview":[{"id":"bird","name":"鸟瞰","pos":[5,9,12],"target":[1,0,3],"isBird":true}]},
             "geometry":{"units":"cm","shared":[{"type":"unknown"}]}}
            """;
        List<String> errors = validate(bad);
        assertThat(errors).anyMatch(e -> e.contains("geometry.units"));
        assertThat(errors).anyMatch(e -> e.contains("geometry.shared[0].type"));
    }
}
