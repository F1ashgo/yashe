package com.yashe.service;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import org.springframework.stereotype.Component;

/**
 * 校验 TourSceneConfig（v1）结构与内部引用。
 * 与前端 view/src/utils/validateTourConfig.ts 规则保持一致。
 */
@Component
public class TourConfigValidator {
    public static final int MAX_CONFIG_BYTES = 2 * 1024 * 1024;
    private static final int MAX_ERRORS = 30;
    private static final int MAX_LABEL = 200;
    private static final Set<String> LIGHTING = Set.of("day", "dusk", "night");
    private static final Set<String> UNITS = Set.of("mm", "m");
    private static final Set<String> PRIMITIVE_TYPES = Set.of(
        "box", "cyl", "window", "door", "drawer", "curtain", "slidingPanel", "screen"
    );
    public static final Set<String> BUILTIN_FURNISHING_MODELS = Set.of("sofa", "chair", "single", "double");
    private static final java.util.regex.Pattern ASSET_KEY = java.util.regex.Pattern.compile("^[A-Za-z0-9._-]{1,120}$");

    /** 结构校验；返回错误列表（为空表示通过）。 */
    public List<String> validateStructure(JsonNode root) {
        Errors e = new Errors();
        if (root == null || !root.isObject()) {
            e.add("配置必须是 JSON 对象");
            return e.list;
        }
        if (!root.path("version").isInt() || root.path("version").asInt() != 1) {
            e.add("version 必须为 1");
        }

        // rooms
        Set<String> roomKeys = new HashSet<>();
        JsonNode rooms = root.path("rooms");
        if (!rooms.isArray() || rooms.isEmpty()) {
            e.add("rooms 必须是非空数组");
        } else {
            for (int i = 0; i < rooms.size(); i++) {
                JsonNode r = rooms.get(i);
                String key = text(r, "key");
                if (key == null) e.add("rooms[" + i + "].key 不能为空");
                else if (!roomKeys.add(key)) e.add("rooms[" + i + "].key 重复：" + key);
                requireLabel(e, r, "label", "rooms[" + i + "].label");
            }
        }

        // povs
        Set<String> povIds = new HashSet<>();
        JsonNode povs = root.path("povs");
        if (!povs.isObject()) {
            e.add("povs 必须是对象（按房间 key 分组）");
        } else {
            povs.fields().forEachRemaining(entry -> {
                String room = entry.getKey();
                if (!roomKeys.contains(room)) e.add("povs." + room + " 对应的房间不存在");
                JsonNode list = entry.getValue();
                if (!list.isArray()) {
                    e.add("povs." + room + " 必须是数组");
                    return;
                }
                for (int i = 0; i < list.size(); i++) {
                    JsonNode p = list.get(i);
                    String path = "povs." + room + "[" + i + "]";
                    String id = text(p, "id");
                    if (id == null) e.add(path + ".id 不能为空");
                    else if (!povIds.add(id)) e.add(path + ".id 重复：" + id);
                    requireLabel(e, p, "name", path + ".name");
                    requireVec3(e, p.path("pos"), path + ".pos");
                    requireVec3(e, p.path("target"), path + ".target");
                }
            });
            if (povIds.isEmpty()) e.add("povs 至少需要一个视角");
        }

        // hotspots
        forEachOptionalArray(e, root, "hotspots", (h, path) -> {
            String povId = text(h, "povId");
            if (povId == null || !povIds.contains(povId)) e.add(path + ".povId 不存在：" + povId);
            requireLabel(e, h, "label", path + ".label");
            requireVec3(e, h.path("pos"), path + ".pos");
        });

        // guidedTourSeq
        JsonNode seq = root.path("guidedTourSeq");
        if (!seq.isMissingNode() && !seq.isNull()) {
            if (!seq.isArray()) e.add("guidedTourSeq 必须是数组");
            else for (int i = 0; i < seq.size(); i++) {
                String id = seq.get(i).isTextual() ? seq.get(i).asText() : null;
                if (id == null || !povIds.contains(id)) e.add("guidedTourSeq[" + i + "] 视角不存在：" + id);
            }
        }

        // walkableZones
        forEachOptionalArray(e, root, "walkableZones", (z, path) -> {
            if (!(z.path("xMin").isNumber() && z.path("xMax").isNumber()
                && z.path("zMin").isNumber() && z.path("zMax").isNumber())) {
                e.add(path + " 需要数字 xMin/xMax/zMin/zMax");
            } else if (z.path("xMin").asDouble() >= z.path("xMax").asDouble()
                || z.path("zMin").asDouble() >= z.path("zMax").asDouble()) {
                e.add(path + " 最小值必须小于最大值");
            }
        });

        // roomPhotos
        forEachOptionalArray(e, root, "roomPhotos", (p, path) -> {
            if (text(p, "assetKey") == null) e.add(path + ".assetKey 不能为空");
            requireLabel(e, p, "label", path + ".label");
            String room = text(p, "room");
            if (room != null && !roomKeys.contains(room)) e.add(path + ".room 不存在：" + room);
            String povId = text(p, "povId");
            if (povId != null && !povIds.contains(povId)) e.add(path + ".povId 不存在：" + povId);
        });

        // gallerySections
        forEachOptionalArray(e, root, "gallerySections", (s, path) -> {
            requireLabel(e, s, "title", path + ".title");
            JsonNode items = s.path("items");
            if (!items.isArray()) {
                e.add(path + ".items 必须是数组");
                return;
            }
            for (int i = 0; i < items.size(); i++) {
                if (text(items.get(i), "assetKey") == null) e.add(path + ".items[" + i + "].assetKey 不能为空");
            }
        });

        // minimap
        JsonNode minimap = root.path("minimap");
        if (!minimap.isMissingNode() && !minimap.isNull()) {
            JsonNode b = minimap.path("bounds");
            if (!(b.path("xMin").isNumber() && b.path("xMax").isNumber()
                && b.path("zMin").isNumber() && b.path("zMax").isNumber())
                || b.path("xMin").asDouble() >= b.path("xMax").asDouble()
                || b.path("zMin").asDouble() >= b.path("zMax").asDouble()) {
                e.add("minimap.bounds 需要有效的 xMin/xMax/zMin/zMax");
            }
            JsonNode mr = minimap.path("rooms");
            if (!mr.isMissingNode() && !mr.isArray()) e.add("minimap.rooms 必须是数组");
            else if (mr.isArray()) for (int i = 0; i < mr.size(); i++) {
                JsonNode r = mr.get(i);
                String path = "minimap.rooms[" + i + "]";
                for (String f : List.of("x", "z", "w", "d")) {
                    if (!r.path(f).isNumber()) e.add(path + "." + f + " 必须是数字");
                }
                String room = text(r, "room");
                if (room != null && !roomKeys.contains(room)) e.add(path + ".room 不存在：" + room);
            }
        }

        // toggles
        Set<String> toggleIds = new HashSet<>();
        forEachOptionalArray(e, root, "toggles", (t, path) -> {
            String id = text(t, "id");
            if (id == null) e.add(path + ".id 不能为空");
            else if (!toggleIds.add(id)) e.add(path + ".id 重复：" + id);
            requireLabel(e, t, "label", path + ".label");
            String kind = text(t, "kind");
            if (kind != null && !"visibility".equals(kind) && !"animation".equals(kind)) {
                e.add(path + ".kind 只能是 visibility / animation");
            }
            if (!"animation".equals(kind)) {
                requireStringArray(e, t.path("nodes"), path + ".nodes");
            } else if (!t.path("nodes").isMissingNode() && !t.path("nodes").isNull()) {
                requireStringArray(e, t.path("nodes"), path + ".nodes");
            }
            JsonNode off = t.path("nodesOff");
            if (!off.isMissingNode() && !off.isNull()) requireStringArray(e, off, path + ".nodesOff");
            JsonNode def = t.path("defaultOn");
            if (!def.isMissingNode() && !def.isNull() && !def.isBoolean()) e.add(path + ".defaultOn 必须是 true/false");
        });

        // interiorLights
        forEachOptionalArray(e, root, "interiorLights", (l, path) -> {
            requireVec3(e, l.path("pos"), path + ".pos");
            JsonNode dist = l.path("distance");
            if (!dist.isMissingNode() && !dist.isNull() && (!dist.isNumber() || dist.asDouble() <= 0)) {
                e.add(path + ".distance 必须是正数");
            }
        });

        // startPovId
        JsonNode start = root.path("startPovId");
        if (!start.isMissingNode() && !start.isNull() && !(start.isTextual() && povIds.contains(start.asText()))) {
            e.add("startPovId 视角不存在：" + start.asText());
        }

        JsonNode ceiling = root.path("ceilingNodes");
        if (!ceiling.isMissingNode() && !ceiling.isNull()) requireStringArray(e, ceiling, "ceilingNodes");

        JsonNode lighting = root.path("lighting").path("default");
        if (!lighting.isMissingNode() && !lighting.isNull()
            && !(lighting.isTextual() && LIGHTING.contains(lighting.asText()))) {
            e.add("lighting.default 只能是 day / dusk / night");
        }

        // comparisonTourId / comparisonTourIds
        JsonNode cmpId = root.path("comparisonTourId");
        if (!cmpId.isMissingNode() && !cmpId.isNull()
            && (!cmpId.isIntegralNumber() || cmpId.asLong() <= 0)) {
            e.add("comparisonTourId 必须是正整数");
        }
        JsonNode cmpIds = root.path("comparisonTourIds");
        if (!cmpIds.isMissingNode() && !cmpIds.isNull()) {
            if (!cmpIds.isArray()) {
                e.add("comparisonTourIds 必须是正整数数组");
            } else {
                for (int i = 0; i < cmpIds.size(); i++) {
                    JsonNode item = cmpIds.get(i);
                    if (!item.isIntegralNumber() || item.asLong() <= 0) {
                        e.add("comparisonTourIds[" + i + "] 必须是正整数");
                    }
                }
            }
        }

        // geometry (procedural / hybrid)
        JsonNode geom = root.path("geometry");
        if (!geom.isMissingNode() && !geom.isNull()) {
            validateGeometry(e, geom);
        }
        return e.list;
    }

    private static void validateGeometry(Errors e, JsonNode geom) {
        if (!geom.isObject()) {
            e.add("geometry 必须是对象");
            return;
        }
        String units = text(geom, "units");
        if (units != null && !UNITS.contains(units)) e.add("geometry.units 只能是 mm 或 m");
        JsonNode ch = geom.path("ceilingHeight");
        if (!ch.isMissingNode() && !ch.isNull() && (!ch.isNumber() || ch.asDouble() <= 0)) {
            e.add("geometry.ceilingHeight 必须是正数");
        }
        validatePrimitives(e, geom.path("shared"), "geometry.shared", false);
        validatePrimitives(e, geom.path("ceiling"), "geometry.ceiling", true);
        JsonNode furnishings = geom.path("furnishings");
        if (!furnishings.isMissingNode() && !furnishings.isNull()) {
            if (!furnishings.isArray()) {
                e.add("geometry.furnishings 必须是数组");
            } else {
                for (int i = 0; i < furnishings.size(); i++) {
                    JsonNode f = furnishings.get(i);
                    String path = "geometry.furnishings[" + i + "]";
                    String model = text(f, "model");
                    boolean isBuiltin = model != null && BUILTIN_FURNISHING_MODELS.contains(model);
                    boolean isCustomGlb = model != null && model.toLowerCase(java.util.Locale.ROOT).endsWith(".glb")
                        && ASSET_KEY.matcher(model).matches();
                    if (!isBuiltin && !isCustomGlb) {
                        e.add(path + ".model 无效：" + model);
                    }
                    requireVec3(e, f.path("position"), path + ".position");
                }
            }
        }
    }

    private static void validatePrimitives(Errors e, JsonNode arr, String path, boolean optional) {
        if (arr.isMissingNode() || arr.isNull()) {
            if (!optional) e.add(path + " 必须是数组");
            return;
        }
        if (!arr.isArray()) {
            e.add(path + " 必须是数组");
            return;
        }
        for (int i = 0; i < arr.size(); i++) {
            JsonNode item = arr.get(i);
            String type = text(item, "type");
            if (type == null || !PRIMITIVE_TYPES.contains(type)) {
                e.add(path + "[" + i + "].type 无效");
            }
        }
    }

    public boolean hasProceduralGeometry(JsonNode root) {
        if (root == null) return false;
        JsonNode shared = root.path("geometry").path("shared");
        return shared.isArray() && !shared.isEmpty();
    }

    /** 配置中引用的所有图片素材 key。 */
    public Set<String> collectImageAssetKeys(JsonNode root) {
        Set<String> keys = new LinkedHashSet<>();
        if (root == null) return keys;
        for (JsonNode p : iterable(root.path("roomPhotos"))) {
            String key = text(p, "assetKey");
            if (key != null) keys.add(key);
        }
        for (JsonNode s : iterable(root.path("gallerySections"))) {
            for (JsonNode item : iterable(s.path("items"))) {
                String key = text(item, "assetKey");
                if (key != null) keys.add(key);
            }
        }
        return keys;
    }

    /** 配置中引用的自定义家具 .glb 素材 key。 */
    public Set<String> collectModelAssetKeys(JsonNode root) {
        Set<String> keys = new LinkedHashSet<>();
        if (root == null) return keys;
        for (JsonNode f : iterable(root.path("geometry").path("furnishings"))) {
            String model = text(f, "model");
            if (model != null && !BUILTIN_FURNISHING_MODELS.contains(model)
                && model.toLowerCase(java.util.Locale.ROOT).endsWith(".glb")) {
                keys.add(model);
            }
        }
        return keys;
    }

    // ---------- helpers ----------

    private interface ItemCheck {
        void check(JsonNode item, String path);
    }

    private static void forEachOptionalArray(Errors e, JsonNode root, String field, ItemCheck check) {
        JsonNode arr = root.path(field);
        if (arr.isMissingNode() || arr.isNull()) return;
        if (!arr.isArray()) {
            e.add(field + " 必须是数组");
            return;
        }
        for (int i = 0; i < arr.size(); i++) check.check(arr.get(i), field + "[" + i + "]");
    }

    private static Iterable<JsonNode> iterable(JsonNode node) {
        return node != null && node.isArray() ? node : List.of();
    }

    private static String text(JsonNode node, String field) {
        JsonNode v = node == null ? null : node.get(field);
        if (v == null || !v.isTextual() || v.asText().isBlank()) return null;
        return v.asText();
    }

    private static void requireLabel(Errors e, JsonNode node, String field, String path) {
        String v = text(node, field);
        if (v == null) e.add(path + " 不能为空");
        else if (v.length() > MAX_LABEL) e.add(path + " 不能超过 " + MAX_LABEL + " 个字符");
    }

    private static void requireVec3(Errors e, JsonNode node, String path) {
        if (!node.isArray() || node.size() != 3
            || !node.get(0).isNumber() || !node.get(1).isNumber() || !node.get(2).isNumber()) {
            e.add(path + " 必须是 3 个数字 [x, y, z]");
        }
    }

    private static void requireStringArray(Errors e, JsonNode node, String path) {
        if (!node.isArray()) {
            e.add(path + " 必须是字符串数组");
            return;
        }
        for (JsonNode n : node) {
            if (!n.isTextual()) {
                e.add(path + " 必须是字符串数组");
                return;
            }
        }
    }

    private static final class Errors {
        final List<String> list = new ArrayList<>();

        void add(String message) {
            if (list.size() < MAX_ERRORS) list.add(message);
        }
    }
}
