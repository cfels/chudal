import { definePlugin } from "@shared/plugin";

// Medal records desktop captures under the Screen Recording category (4533 /
// 1b7CpvXVSuB). When a game is running at the same time, re-tag the clip under
// that game and move/rename it like Medal's own game recordings.
export default definePlugin({
    name: "DesktopGameDetect",
    description:
        "Categorizes Screen Recording clips under the running game whenever Medal detects a game alongside desktop capture.",
    category: "Experimental",
    enabledByDefault: true,
    mainPatches: [
        {
            find: "exportStatsDuration:",
            replacement: [
                {
                    match: /async function (\i)\((\i)\)\{const\{createdAt:(\i)=Date\.now\(\),gameCategoryId:/,
                    replace:
                        'async function $1($2){if($2&&(!$2.gameCategoryId||String($2.gameCategoryId)==="4533"||String($2.gameCategoryId)==="1b7CpvXVSuB")){const _g=($2.gameState?.contexts??(typeof Qi==="function"?Qi()?.contexts:null)??[]).find(c=>c?.type==="CATEGORY"&&c.externalId&&String(c.externalId)!=="4533"&&String(c.externalId)!=="1b7CpvXVSuB");if(_g?.externalId)$2={...$2,gameCategoryId:_g.externalId,captionName:_g.name??$2.captionName}}const{createdAt:$3=Date.now(),gameCategoryId:'
                },
                {
                    match: /(let (\i)=\i,(\i)=\i;)(if\(\2&&(\i)!=="session"\|\|\3\)\{const \i=await \i\(\i\.FileRename\);if\(\i\)try\{const \i=await \i\("User",null\),\i=\i\(\i,\{game:\(await (\i)\((\i)\)\)\?\.categoryName\?\?(\i),createdAt:\i,username:\i\?\.userName\}\),\i=await (\i)\((\i)\.default\.join\(\i\.default\.dirname\((\i)\),\i\+\i\.default\.extname\(\i\)\)\);await (\i)\.default\.rename\(\i,)/,
                    replace:
                        '$1if($11&&$5!=="session"&&String($7)!=="4533"&&String($7)!=="1b7CpvXVSuB"){try{const _gn=(await $6($7))?.categoryName??$8,_dir=$10.default.dirname($11),_base=$10.default.basename(_dir).toLowerCase();if(_gn&&(_base==="screen recording"||_base==="screen capture"||_base==="desktop capture")){const _safe=_gn.replace(/[<>:"/\\\\|?*\\x00-\\x1f]/g,"").replace(/\\.+$/,"").trim();if(_safe){const _targetDir=$10.default.join($10.default.dirname(_dir),_safe);await $12.default.mkdir(_targetDir,{recursive:!0});const _compact=_safe.replace(/[^a-zA-Z0-9]/g,""),_origName=$10.default.basename($11),_newName=_compact?_origName.replace(/^MedalTV(?:ScreenRecording|ScreenCapture|DesktopCapture)(?=\\d)/i,"MedalTV"+_compact):_origName;const _dest=await $9($10.default.join(_targetDir,_newName));await $12.default.rename($11,_dest);$11=_dest;$2&&($2=$11);$3&&($3=$11)}}}catch(_e){console.error("[DesktopGameDetect] rename failed:",_e)}}$4'
                }
            ]
        }
    ]
});
