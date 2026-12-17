# 离线解包与静态数据清洗说明（仅我方本机执行）

本目录用于从 `D:\SteamLibrary\steamapps\common\Palworld\Pal\Content\Paks\Pal-Windows.pak`（UE5 PakVersion=11，索引未加密）提取并清洗 `public/data/game/` 所需静态数据包。

## 已确认的核心表路径
- 帕鲁基础参数与 `CombiRank`：`Pal/Content/Pal/DataTable/Character/DT_PalMonsterParameter.uasset`
- 特殊固定配种公式：`Pal/Content/Pal/DataTable/Character/DT_PalCombiUnique.uasset`
- 被动词条主表：`Pal/Content/Pal/DataTable/PassiveSkill/DT_PassiveSkill_Main.uasset`
- 浓缩升星消耗：`Pal/Content/Pal/DataTable/Character/DT_CharacterUpgradeMasterDataTable.uasset`
- 12 捕经验表：`Pal/Content/Pal/DataTable/Exp/DT_PalCaptureBonusExpTable.uasset`
- 据点建筑与分配：`Pal/Content/Pal/DataTable/MapObject/Building/DT_BuildObjectDataTable.uasset`、`DT_MapObjectAssignData.uasset`
- 研究所与远征：`Pal/Content/Pal/DataTable/Lab/DT_LabResearchDataTable.uasset`、`CharacterTeamMission/DT_CharacterTeamMissionDataTable.uasset`
- 地图参数与底图：`Pal/Content/Pal/DataTable/WorldMapUIData/DT_WorldMapUIData.uasset`、`Pal/Content/Pal/Texture/UI/Map/T_WorldMap.uasset`
- 简中与英文本地化：`Pal/Content/L10N/zh-Hans/Pal/DataTable/Text/`、`Pal/Content/L10N/en/Pal/DataTable/Text/`
- 翠叶鼠与各类 Relic 蓝图：`Pal/Content/Pal/Blueprint/MapObject/Object/LevelObject/BP_LevelObject_Relic_*.uasset`（分布在 `PL_MainWorld5` 分区单元格内）

## 执行步骤
1. 使用 RE-UE4SS / Dumper-7 针对当前版本导出 `Mappings.usmap`（因 `.uasset` 为 UE5 Unversioned Properties）。
2. 通过 FModel 或 CUE4Parse 脚本挂载 `Pal-Windows.pak` 与 `.usmap`，导出上述 DataTable 为原始 JSON，并提取 `T_WorldMap` 与 `Pal/Content/Pal/Texture/PalIcon/Normal/`。
3. 运行清洗脚本转换并校验输出结构符合 `src/contracts/game-data.ts` 后，提交到 `public/data/game/` 供前端与协作者消费。
