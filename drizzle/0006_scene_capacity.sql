-- 每个账户最多100个场景（含4个预设）；AFTER触发器不影响忽略重复项的初始化。
CREATE TRIGGER scene_capacity_insert AFTER INSERT ON scenes
WHEN (SELECT COUNT(*) FROM scenes WHERE user_id=NEW.user_id)>100
BEGIN
  SELECT RAISE(ABORT, 'SCENE_LIMIT_100');
END;
