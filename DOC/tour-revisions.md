# Reviewing a tour revision

## Client workflow

Open the existing tour link. The selector beside the back button lists published revisions with dates and summaries. Switch between versions to compare the same camera view. Only one model is loaded at a time. Select 批注 and then 查看原版 to see a comment's original location. 查看最新 returns to the most recent scene. The list includes resolved notes. Use 在 3D 中显示已解决标注 to show their pins.

Only the latest version accepts client feedback. Historical comments retain their original positions and attachments. A client whose submission conflicts with a release can carry their text and file to the new version and select another point. This buffer lasts only in the current viewer session.

## Designer workflow

1. Edit the existing plan in the admin tour list. Save any edits before opening 版本管理. Use the new project importer only when new plan IDs are intentional.
2. Select the project ZIP, click 检查修订 ZIP and explicitly map every manifest plan to a different existing plan. Include the plan being edited. An A-only ZIP updates A alone. Staging replaces the selected working copies and any pending pin placements. Back up unfinished drafts before replacing them.
3. Preview each selected draft. Use 在草稿中重新定位 and click the new location in 3D. Pins automatically carry forward only if the scene, model and asset records are unchanged. With changed assets, review every location. Unverified notes remain in the list with their original view.
4. Describe the client-visible changes and publish the whole batch while still in the editor. A stale draft or new feedback requires reloading and checking again. The batch selection is local to the editor session. If you leave, working copies remain in the database.
5. To undo a release, use 版本历史与恢复, restore a version to the draft, review and publish again. V1 restored after V2 becomes V3. All earlier versions remain accessible.

## Isolated Unit 13 demo

Use a private working directory containing v1.zip (A first and B second) and v2.zip (A only with manifest key A). The local fixture uses sample comments, a random share link and temporary H2 storage. The test users are admin@example.test and member@example.test with password local-review-13. Keep both ports on loopback.

Run from the repository root with Java, Maven, Python 3 and installed frontend dependencies. Set DEMO_DIR to the private directory first.

```sh
(cd api && mvn -Dnet.bytebuddy.experimental=true test) || exit 1
CP=$(python3 -c 'import glob,xml.etree.ElementTree as ET; print(ET.parse(glob.glob("api/target/surefire-reports/TEST-*.xml")[0]).find(".//property[@name=\"java.class.path\"]").get("value"))')
MAIN="$PWD/view/tests/Preview.java"
(cd "${DEMO_DIR:?}" && java -cp "$CP" "$MAIN")
```

In a second terminal run `cd view && node tests/version-preview.mjs`. Open the URL written to local-url in the private directory. Stop both processes with Ctrl+C. Restarting the API reseeds the demo and changes the link. Remove temporary fixture assets when no longer needed.

## Before a separate deployment

- Pause writes. Back up MySQL and the private tour files together. Rehearse restoration in isolation. Compare plan IDs and owners, linked plans, link validity, comment IDs and review counts. Check every referenced file and photo against sizes and checksums. Keep tokens, photos and user details out of logs.
- Apply sql/migrations/20261222_tour_revisions.sql to the restored copy. Start the new API with --app.archive-existing-tours=true before allowing traffic. Repeat once to check idempotence, then remove that flag. Existing published plans and explicitly shared plans including linked same-owner alternatives receive their first archive. Review those links before migration. V1 records the available state. Earlier overwritten designs require backups.
- Verify member ownership, guest access, expiry, revocation, read-only history, mobile views, ZIP rollback, placement changes and original photo links. Confirm the original scene visually. The bundled Unit 13 legacy fallback is frozen in unit13Legacy.json. Future engine or material changes can still affect rendering.
- Only after separate approval, repeat the rehearsed backup and migration with production writes paused. Verify before reopening. For software failures, pause writes and preserve the database, recent feedback and new asset files. Avoid running an older API against working copies because it could serve unpublished edits. Reconcile any later comments before restoring a backup.
