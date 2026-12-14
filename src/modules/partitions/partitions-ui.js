// AGY Lite - Project Partitions UI primitives, zh-CN/en i18n, icons & isolated CSS
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const NS = 'http://www.w3.org/2000/svg';
  const STORAGE_KEY = 'agLite.projectPartitions.v1';
  const STYLE_ID = 'ag-lite-partitions-css';
  const HIDE_STYLE_ID = 'ag-lite-partitions-hide-css';
  const ROOT_ATTR = 'data-ag-lite-partitions';
  const MAX_VISIBLE_CONVS = 8;

  const NO_TR_ATTRS = Object.fromEntries(
    'translate=no|data-no-translate=true|data-ag-localization-skip=true|data-agy-no-translate=true|data-ag-no-i18n=|data-ag-lite-owned=1'
      .split('|')
      .map((s) => s.split('='))
  );

  // Pure ASCII CSS, zero :has(, zero backdrop-filter, adapts automatically to native light/dark mode
  const PARTITIONS_CSS =
    '.ag-lite-part-popup,.ag-lite-part-dialog,.ag-lite-part-toast{--ap-bg:var(--popover,var(--card,#181920));--ap-dbg:var(--card,#181920);--ap-bd:var(--border,rgba(255,255,255,.12));--ap-sh:inset 0 1px 0 rgba(255,255,255,.1),0 20px 44px -14px rgba(0,0,0,.65);--ap-hv:rgba(186,210,255,.08);--ap-sel:rgba(130,174,255,.13);--ap-err:#F28B82;--ap-sep:rgba(214,226,255,.1);--ap-inp:rgba(0,0,0,.22);color:var(--foreground);font-family:var(--font-sans,inherit);}' +
    ':is(html[data-ag-lite-theme="light"],html[data-theme="light"],html:is(.light,.light-theme,.theme-light),body:is(.theme-light,.light-theme,.light)) :is(.ag-lite-part-popup,.ag-lite-part-dialog,.ag-lite-part-toast){--ap-bg:var(--popover,rgba(255,255,255,.98));--ap-dbg:var(--card,#FFFFFF);--ap-bd:rgba(15,23,42,.12);--ap-sh:0 1px 3px rgba(15,23,42,.08),0 18px 38px -12px rgba(15,23,42,.16);--ap-hv:rgba(15,23,42,.055);--ap-sel:color-mix(in srgb,var(--primary,#2563EB) 10%,transparent);--ap-err:#DC2626;--ap-sep:rgba(15,23,42,.09);--ap-inp:#FFFFFF;}' +
    ':is(.ag-lite-part-sec-toggle,.ag-lite-part-icon-btn,.ag-lite-part-proj-btn,.ag-lite-part-conv-row,.ag-lite-part-more-convs,.ag-lite-part-popup-item,.ag-lite-part-btn,.ag-lite-part-toast-act){appearance:none;border:none;background:transparent;font-family:inherit;cursor:pointer;}' +
    ':is(.ag-lite-part-sec-toggle,.ag-lite-part-sec-chev,.ag-lite-part-sec-actions,.ag-lite-part-icon-btn,.ag-lite-part-proj-icon,.ag-lite-part-proj-actions,.ag-lite-part-conv-actions,.ag-lite-part-conv-meta,.ag-lite-part-pin,.ag-lite-part-popup-icon,.ag-lite-part-popup-check,.ag-lite-part-menu-chev){display:inline-flex;align-items:center;}' +
    ':is(.ag-lite-part-sec-head,.ag-lite-part-proj-row,.ag-lp-cw,.ag-lite-part-proj-btn,.ag-lite-part-conv-row,.ag-lp-ce,.ag-lite-part-popup-item,.ag-lite-part-dialog-actions,.ag-lite-part-toast){display:flex;align-items:center;}' +
    ':is(.ag-lite-partitions-root,.ag-lite-part-section,.ag-lite-part-project,.ag-lite-part-grid-inner,.ag-lite-part-conv-list,.ag-lite-part-popup,.ag-lite-part-dialog){display:flex;flex-direction:column;}' +
    ':is(.ag-lite-part-proj-btn,.ag-lite-part-conv-row,.ag-lite-part-more-convs,.ag-lite-part-popup-item){transition:background .12s,color .12s;}' +
    ':is(.ag-lite-part-sec-chev,.ag-lite-part-sec-actions,.ag-lite-part-icon-btn,.ag-lite-part-proj-icon,.ag-lite-part-conv-actions,.ag-lite-part-conv-meta,.ag-lp-ud,.ag-lite-part-menu-badge,.ag-lite-part-menu-chev,.ag-lite-part-popup-icon,.ag-lite-part-popup-check,.ag-lite-part-toast-act){flex-shrink:0;}' +
    '.ag-lite-partitions-root{gap:4px;padding:2px 0 6px;width:100%;contain:style;user-select:none;}' +
    '.ag-lite-part-section,.ag-lite-part-project{width:100%;}' +
    '.ag-lite-part-project{position:relative;}' +
    '.ag-lite-part-proj-row[draggable="true"]{cursor:grab;}' +
    '.ag-lite-part-proj-row[draggable="true"]:active{cursor:grabbing;}' +
    '.ag-lp-dg{opacity:.42;}' +
    '.ag-lp-db::before,.ag-lp-da::after{content:"";position:absolute;left:10px;right:8px;height:2px;border-radius:9px;background:var(--primary,#3186FF);pointer-events:none;z-index:4;}' +
    '.ag-lp-db::before{top:-1px;}' +
    '.ag-lp-da::after{bottom:-1px;}' +
    '.ag-lp-ds>.ag-lite-part-sec-head{background:color-mix(in srgb,var(--primary,#3186FF) 14%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--primary,#3186FF) 45%,transparent);}' +
    '.ag-lite-part-sec-head{position:sticky;top:0;z-index:5;justify-content:space-between;gap:4px;padding:4px 6px 4px 8px;min-height:24px;background-color:var(--sidebar,var(--background));}' +
    '.ag-lite-part-sec-toggle{padding:0;margin:0;flex:1 1 auto;min-width:0;gap:3px;text-align:left;font-size:11.5px;font-weight:600;letter-spacing:.02em;color:color-mix(in srgb,var(--foreground) 74%,transparent);transition:color .14s;}' +
    '.ag-lite-part-sec-toggle:hover{color:var(--foreground);}' +
    '.ag-lite-part-sec-title,.ag-lite-part-proj-name,.ag-lite-part-conv-title,.ag-lite-part-popup-label,.ag-lite-part-toast-msg{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}' +
    '.ag-lite-part-proj-name,.ag-lite-part-conv-title,.ag-lite-part-popup-label,.ag-lite-part-toast-msg{flex:1 1 auto;min-width:0;}' +
    '.ag-lite-part-sec-chev{justify-content:center;opacity:0;transform:rotate(90deg);transition:opacity .15s,transform .16s cubic-bezier(.34,1.4,.64,1);}' +
    '.ag-lite-part-sec-head:is(:hover,:focus-within) .ag-lite-part-sec-chev{opacity:.65;}' +
    '.ag-lite-part-section[data-collapsed="true"] .ag-lite-part-sec-chev{opacity:.58;transform:rotate(0deg);}' +
    '.ag-lite-part-sec-actions{gap:2px;opacity:0;pointer-events:none;transition:opacity .14s;}' +
    '.ag-lite-part-sec-head:is(:hover,:focus-within) .ag-lite-part-sec-actions,.ag-lite-part-proj-row:is(:hover,:focus-within) .ag-lite-part-proj-actions,.ag-lp-cw:is(:hover,:focus-within,[data-menu-open="1"]):not([data-editing="1"]) .ag-lite-part-conv-actions{opacity:1;pointer-events:auto;}' +
    '.ag-lite-part-add-btn{height:20px!important;width:20px!important;padding:0!important;border:0!important;background:transparent!important;color:var(--muted-foreground)!important;border-radius:6px!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;cursor:pointer!important;flex-shrink:0!important;transition:background .12s,color .12s!important;}' +
    '.ag-lite-part-add-btn:hover{background:var(--sidebar-secondary,var(--secondary))!important;color:var(--foreground)!important;}' +
    '.ag-lite-part-icon-btn{color:var(--muted-foreground);width:20px;height:20px;padding:0;border-radius:6px;justify-content:center;transition:background .12s,color .12s,transform .12s;}' +
    '.ag-lite-part-icon-btn:hover{background:var(--sidebar-secondary,rgba(255,255,255,.08));color:var(--foreground);}' +
    '.ag-lite-part-icon-btn:active{transform:scale(.92);}' +
    '.ag-lite-part-grid{display:grid;grid-template-rows:1fr;opacity:1;transition:grid-template-rows .2s cubic-bezier(.22,1,.36,1),opacity .16s;}' +
    '.ag-lite-part-grid[data-collapsed="1"]{grid-template-rows:0fr;opacity:0;pointer-events:none;}' +
    '.ag-lite-part-grid-inner{overflow:hidden;gap:1px;}' +
    '.ag-lite-part-proj-row,.ag-lp-cw{position:relative;width:100%;}' +
    '.ag-lite-part-proj-btn{width:100%;min-height:28px;height:28px;padding:4px 50px 4px 10px;border-radius:8px;gap:6px;text-align:left;font-size:12.5px;font-weight:500;color:var(--secondary-foreground);}' +
    '.ag-lite-part-proj-btn:hover,.ag-lite-part-proj-row:hover .ag-lite-part-proj-btn{background:var(--sidebar-muted,rgba(255,255,255,.05));color:var(--foreground);}' +
    '.ag-lite-part-proj-icon{justify-content:center;width:18px;height:18px;color:var(--muted-foreground);transition:color .12s;}' +
    '.ag-lite-part-proj-row:hover .ag-lite-part-proj-icon,.ag-lite-part-project[data-expanded="1"]>.ag-lite-part-proj-row .ag-lite-part-proj-icon{color:var(--secondary-foreground);}' +
    '.ag-lite-part-proj-actions,.ag-lite-part-conv-actions{position:absolute;right:4px;top:50%;transform:translateY(-50%);gap:2px;opacity:0;pointer-events:none;transition:opacity .12s;z-index:2;}' +
    '.ag-lite-part-conv-list{padding:1px 0 2px;gap:1px;}' +
    '.ag-lite-part-conv-row{position:relative;width:100%;min-height:29px;padding:5px 8px 5px 30px;border-radius:10px;justify-content:space-between;gap:8px;text-align:left;font-size:13px;line-height:1.35;color:var(--secondary-foreground);}' +
    '.ag-lite-part-conv-row:hover,.ag-lp-cw:is(:hover,[data-menu-open="1"]) .ag-lite-part-conv-row:not([data-selected="true"]){background:var(--sidebar-muted,rgba(255,255,255,.05));color:var(--foreground);}' +
    '.ag-lp-cw:is(:hover,:focus-within,[data-menu-open="1"]):not([data-editing="1"]) .ag-lite-part-conv-meta{display:none;}' +
    '.ag-lp-cw:is(:hover,:focus-within,[data-menu-open="1"]):not([data-editing="1"]) .ag-lite-part-conv-row{padding-right:48px;}' +
    '.ag-lp-cw[data-editing="1"] .ag-lite-part-conv-row,.ag-lp-cw[data-editing="1"] .ag-lite-part-conv-actions{display:none;}' +
    '.ag-lp-ce{flex:1 1 auto;min-width:0;min-height:29px;padding:3px 8px 3px 30px;}' +
    '.ag-lp-ci{width:100%;height:23px;padding:0 6px;border-radius:6px;border:1px solid var(--primary,#669DF6);background:var(--ap-inp);color:var(--foreground);font:inherit;font-size:12.5px;outline:none;}' +
    '.ag-lp-ud{width:6px;height:6px;border-radius:999px;background:var(--primary,#669DF6);}' +
    '.ag-lp-cw[data-unread="1"] .ag-lite-part-conv-title{font-weight:600;color:var(--foreground);}' +
    '.ag-lite-part-conv-meta{gap:4px;color:var(--muted-foreground);font-size:11px;font-variant-numeric:tabular-nums;}' +
    '.ag-lite-part-conv-time{opacity:.72;}' +
    '.ag-lite-part-pin{color:var(--primary);opacity:.82;}' +
    '.ag-lite-part-spinner{display:grid;place-content:center;width:14px;height:14px;grid-template-columns:repeat(2,3.5px);gap:2px;opacity:.8;}' +
    '.ag-lite-part-spinner span{width:3.5px;height:3.5px;border-radius:999px;background:currentColor;animation:agentStateDot 1.4s ease-in-out infinite;}' +
    '.ag-lite-part-empty{padding:4px 12px;font-size:11.5px;color:var(--muted-foreground);opacity:.62;}' +
    '.ag-lite-part-empty-conv{padding-left:30px;}' +
    '.ag-lite-part-more-convs{padding:3px 8px 3px 30px;border-radius:8px;text-align:left;font-size:11.5px;color:var(--muted-foreground);}' +
    '.ag-lite-part-more-convs:hover{color:var(--foreground);background:rgba(255,255,255,.04);}' +
    '.ag-lite-part-menu-item{width:100%;display:flex!important;align-items:center!important;gap:8px!important;border:0!important;background:transparent;color:var(--foreground);text-align:left;cursor:pointer;font-family:inherit;}' +
    '.ag-lite-part-menu-badge{max-width:74px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px;line-height:1;padding:2px 6px;border-radius:999px;background:color-mix(in srgb,var(--primary,#669DF6) 14%,transparent);color:var(--primary,#8AB4F8);}' +
    '.ag-lite-part-menu-chev{margin-left:2px;opacity:.65;}' +
    '.ag-lite-part-popup{position:fixed;z-index:2147483640;min-width:176px;max-width:250px;padding:5px;border-radius:13px;background:var(--ap-bg);border:1px solid var(--ap-bd);box-shadow:var(--ap-sh);gap:1px;animation:ag-lite-part-pop-in .14s cubic-bezier(.22,1,.36,1) both;}' +
    '@keyframes ag-lite-part-pop-in{from{opacity:0;transform:scale(.965);}to{opacity:1;transform:scale(1);}}' +
    '@keyframes ag-lite-part-toast-in{from{opacity:0;transform:translateY(8px);}to{opacity:1;transform:translateY(0);}}' +
    '.ag-lite-part-popup-item{color:inherit;width:100%;min-height:30px;padding:4px 9px;border-radius:8px;gap:8px;font-size:13px;line-height:18px;text-align:left;}' +
    '.ag-lite-part-popup-item:hover:not(:disabled),.ag-lite-part-popup-item[data-highlighted="1"]{background:var(--ap-hv);}' +
    '.ag-lite-part-popup-item.is-selected{background:var(--ap-sel);font-weight:500;}' +
    '.ag-lite-part-popup-item.is-danger{color:var(--ap-err);}' +
    '.ag-lite-part-popup-item.is-danger:hover:not(:disabled){background:rgba(234,67,53,.13);color:#FCA5A5;}' +
    '.ag-lite-part-popup-item:disabled{opacity:.38;cursor:default;}' +
    '.ag-lite-part-popup-icon{justify-content:center;width:16px;height:16px;opacity:.82;}' +
    '.ag-lite-part-popup-check{color:var(--primary,#8AB4F8);}' +
    '.ag-lite-part-popup-sep{height:1px;margin:4px 8px;background:linear-gradient(90deg,transparent,var(--ap-sep) 14%,var(--ap-sep) 86%,transparent);}' +
    '.ag-lite-part-popup-empty{padding:6px 10px;font-size:12px;color:var(--muted-foreground);opacity:.72;}' +
    '.ag-lite-part-dialog-backdrop{position:fixed;inset:0;z-index:2147483645;background:rgba(0,0,0,.44);display:flex;align-items:center;justify-content:center;padding:16px;}' +
    '.ag-lite-part-dialog{width:min(340px,100%);padding:16px;border-radius:14px;background:var(--ap-dbg);border:1px solid var(--ap-bd);box-shadow:var(--ap-sh);gap:10px;animation:ag-lite-part-pop-in .15s cubic-bezier(.22,1,.36,1) both;}' +
    '.ag-lite-part-dialog-title{font-size:14px;font-weight:600;}' +
    '.ag-lite-part-dialog-msg{font-size:12.5px;line-height:1.45;color:var(--secondary-foreground);word-break:break-word;}' +
    '.ag-lite-part-dialog-input{width:100%;height:34px;padding:0 10px;border-radius:9px;border:1px solid var(--ap-bd);background:var(--ap-inp);color:var(--foreground);font-size:13px;font-family:inherit;outline:none;transition:border-color .13s,box-shadow .13s;}' +
    '.ag-lite-part-dialog-input:focus{border-color:var(--primary,#669DF6);box-shadow:0 0 0 2px var(--ap-sel);}' +
    '.ag-lite-part-dialog-err{min-height:14px;font-size:11.5px;color:var(--ap-err);}' +
    '.ag-lite-part-dialog-actions{justify-content:flex-end;gap:8px;}' +
    '.ag-lite-part-btn{height:30px;padding:0 12px;border-radius:8px;border:1px solid var(--ap-bd);color:var(--secondary-foreground);font-size:12.5px;font-weight:500;transition:background .12s,color .12s,border-color .12s;}' +
    '.ag-lite-part-btn:hover{background:rgba(255,255,255,.06);color:var(--foreground);}' +
    '.ag-lite-part-btn-primary{border-color:transparent;background:var(--primary,#669DF6);color:var(--primary-foreground,#FFF);}' +
    '.ag-lite-part-btn-primary:hover{filter:brightness(1.08);background:var(--primary,#669DF6);color:var(--primary-foreground,#FFF);}' +
    '.ag-lite-part-btn-danger{border-color:rgba(248,113,113,.38);background:rgba(234,67,53,.13);color:var(--ap-err);}' +
    '.ag-lite-part-btn-danger:hover{background:rgba(234,67,53,.22);border-color:rgba(248,113,113,.55);}' +
    '.ag-lite-part-toast{position:fixed;right:20px;bottom:20px;z-index:2147483642;max-width:min(360px,calc(100vw - 32px));padding:8px 12px;border-radius:11px;background:var(--ap-bg);border:1px solid var(--ap-bd);box-shadow:var(--ap-sh);font-size:12.5px;font-weight:500;line-height:1.35;gap:10px;pointer-events:auto;animation:ag-lite-part-toast-in .16s cubic-bezier(.22,1,.36,1) both;transition:opacity .2s,transform .2s;}' +
    '.ag-lite-part-toast.is-leaving{opacity:0;transform:translateY(6px);pointer-events:none;}' +
    '.ag-lite-part-toast-act{background:var(--ap-sel);color:var(--primary,#8AB4F8);padding:3px 9px;border-radius:7px;font-size:12px;font-weight:600;line-height:1.3;transition:filter .12s;}' +
    '.ag-lite-part-toast-act:hover{filter:brightness(1.15);}' +
    '@media (prefers-reduced-motion:reduce){.ag-lite-part-popup,.ag-lite-part-dialog,.ag-lite-part-toast,.ag-lite-part-grid,.ag-lite-part-spinner span{animation:none!important;transition:none!important;}}';

  const I18N_KEYS =
    'partition|newPartition|renamePartition|deletePartition|moveUp|moveDown|removeFromPartition|noPartitions|emptyProjects|emptyConvs|copyProjectName|projectSettings|revealInExplorer|deleteProject|newConvInProject|projectOptions|partitionOptions|showMore|showLess|inputPlaceholder|confirm|cancel|copied|movedTo|removedToast|createdToast|renamedToast|deletedToast|duplicateName|emptyName|untitled|now|pinConv|unpinConv|markUnread|markRead|renameConv|archiveConv|copyTitle|copyId|splitRight|splitDown|stopConv|deleteConv|delConvTitle|delConvMsg|archivedToast|undo|copiedTitle|copiedId|splitErr|actionFailed|moreOptions'.split('|');

  const I18N_PACKS = {
    'zh-CN':
      '分区|新建分区|重命名分区|删除分区|上移分区|下移分区|移出分区|暂无分区|暂无项目|暂无会话|复制项目名称|项目配置|在文件资源管理器中显示|删除项目|在项目中新建会话|项目选项|分区选项|显示更多|收起|输入分区名称|确定|取消|已复制项目名称|已归入分区「{0}」|已移回 Projects|已创建分区「{0}」|已重命名为「{0}」|已删除分区，项目已移回 Projects|已存在同名分区|分区名称不能为空|未命名会话|刚刚|置顶|取消置顶|标为未读|标为已读|重命名|归档|复制对话标题|复制对话 ID|向右侧分屏|向下分屏|停止运行|删除对话|删除对话|确定永久删除「{0}」？|已归档「{0}」|撤销|已复制标题|已复制 ID|请先打开对话再分屏|操作失败|更多选项',
    en:
      'Partition|New Partition|Rename Partition|Delete Partition|Move Up|Move Down|Remove from Partition|No partitions yet|No projects|No conversations|Copy Project Name|Project Settings|Show in File Explorer|Delete Project|New Conversation in Project|Project options|Partition options|Show more|Show less|Partition name|Confirm|Cancel|Project name copied|Moved to "{0}"|Moved back to Projects|Created partition "{0}"|Renamed to "{0}"|Partition deleted; projects returned to Projects|Partition name already exists|Partition name cannot be empty|Untitled|now|Pin|Unpin|Mark Unread|Mark Read|Rename|Archive|Copy Title|Copy ID|Split Right|Split Down|Stop|Delete|Delete Conversation|Delete "{0}" permanently?|Archived "{0}"|Undo|Title copied|ID copied|Open chat to split|Action failed|More options',
  };

  const I18N = {};
  for (const [k, raw] of Object.entries(I18N_PACKS)) {
    const arr = raw.split('|');
    const obj = {};
    for (let i = 0; i < I18N_KEYS.length; i++) obj[I18N_KEYS[i]] = arr[i] || '';
    I18N[k] = obj;
  }

  const ICON_PATHS = {
    partition: ['M3 6.5A1.5 1.5 0 0 1 4.5 5H10l1.6 1.8H19.5A1.5 1.5 0 0 1 21 8.3V17.5A1.5 1.5 0 0 1 19.5 19H4.5A1.5 1.5 0 0 1 3 17.5Z', 'M3 10.5H21'],
    partitionAdd: ['M3 6.5A1.5 1.5 0 0 1 4.5 5H10l1.6 1.8H19.5A1.5 1.5 0 0 1 21 8.3V11', 'M3 10.5H13', 'M3 6.5V17.5A1.5 1.5 0 0 0 4.5 19H12', 'M17.5 13.5V20.5', 'M14 17H21'],
    folder: ['M3 7.5A2 2 0 0 1 5 5.5H9.6L11.4 7.5H19A2 2 0 0 1 21 9.5V17A2 2 0 0 1 19 19H5A2 2 0 0 1 3 17Z'],
    folderOpen: ['M3 7.5A2 2 0 0 1 5 5.5H9.4L11.2 7.5H18.5A1.5 1.5 0 0 1 20 9V10.5H5.5L3 17.5Z', 'M5.5 10.5H21L18.8 18A1.5 1.5 0 0 1 17.4 19H4.2A1.2 1.2 0 0 1 3.1 17.4Z'],
    chevronRight: ['M9 6L15 12L9 18'],
    check: ['M5 12.5L9.5 17L19 7.5'],
    plus: ['M12 5V19', 'M5 12H19'],
    moreVert: ['M12 5.5A1 1 0 1 0 12 7.5A1 1 0 1 0 12 5.5Z', 'M12 11A1 1 0 1 0 12 13A1 1 0 1 0 12 11Z', 'M12 16.5A1 1 0 1 0 12 18.5A1 1 0 1 0 12 16.5Z'],
    copy: ['M9 9H19V19H9Z', 'M5 15H4A1.5 1.5 0 0 1 2.5 13.5V4.5A1.5 1.5 0 0 1 4 3H13A1.5 1.5 0 0 1 14.5 4.5V5.5'],
    settings: ['M12 15A3 3 0 1 0 12 9A3 3 0 0 0 12 15Z', 'M12 7A5 5 0 1 0 12 17A5 5 0 0 0 12 7Z', 'M12 2V4M12 20V22M4.9 4.9L6.3 6.3M17.7 17.7L19.1 19.1M2 12H4M20 12H22M4.9 19.1L6.3 17.7M17.7 6.3L19.1 4.9'],
    external: ['M14 4H20V10', 'M10 14L20 4', 'M20 14V18.5A1.5 1.5 0 0 1 18.5 20H5.5A1.5 1.5 0 0 1 4 18.5V5.5A1.5 1.5 0 0 1 5.5 4H10'],
    trash: ['M3 6H21', 'M8 6V4H16V6', 'M6 6L7 20A1.5 1.5 0 0 0 8.5 21H15.5A1.5 1.5 0 0 0 17 20L18 6'],
    edit: ['M12 20H21', 'M16.5 3.5A2.12 2.12 0 0 1 19.5 6.5L7 19L3 20L4 16Z'],
    arrowUp: ['M12 19V5', 'M6 11L12 5L18 11'],
    arrowDown: ['M12 5V19', 'M6 13L12 19L18 13'],
    undo: ['M9 14L4 9L9 4', 'M20 20V13A4 4 0 0 0 16 9H4'],
    pin: ['M12 17V22', 'M5 17H19V15L17 13V7L19 5V4H5V5L7 7V13L5 15Z'],
    unpin: ['M12 17V22', 'M5 17H19V15L17 13V9', 'M9 4H17V5L15 7V10', 'M3 3L21 21'],
    unread: ['M21 12A9 9 0 1 1 13 3.1', 'M19 5A2.5 2.5 0 1 1 14 5A2.5 2.5 0 1 1 19 5Z'],
    archive: ['M3 6H21V9H3Z', 'M5 9V19A2 2 0 0 0 7 21H17A2 2 0 0 0 19 19V9', 'M10 13H14'],
    split: ['M4 5H20V19H4Z', 'M12 5V19'],
    splitDown: ['M4 5H20V19H4Z', 'M4 12H20'],
    stop: ['M6 6H18V18H6Z'],
  };

  const safe = (fn) => { try { return fn(); } catch { return undefined; } };
  const fmt = (tpl, ...args) => String(tpl || '').replace(/\{(\d+)\}/g, (_, i) => String(args[+i] ?? ''));
  const cssEsc = (s) => (typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(s) : String(s).replace(/["\\]/g, '\\$&'));
  const isFn = (v) => typeof v === 'function';
  const qs = (n, s) => n?.querySelector?.(s) || null;
  const ga = (n, k) => n?.getAttribute?.(k);
  const rectOf = (n, def) => (n?.getBoundingClientRect ? n.getBoundingClientRect() : def);
  function resolveAnchorRect(anchor, fallbackEl = null) {
    if (anchor && isFn(anchor.getBoundingClientRect)) return anchor.getBoundingClientRect();
    if (anchor && (anchor.clientX || anchor.clientY)) return { left: anchor.clientX, right: anchor.clientX, top: anchor.clientY, bottom: anchor.clientY };
    if (anchor && (typeof anchor.left === 'number' || typeof anchor.top === 'number')) {
      return { left: anchor.left || 0, right: anchor.right ?? anchor.left ?? 0, top: anchor.top || 0, bottom: anchor.bottom ?? anchor.top ?? 0 };
    }
    return rectOf(fallbackEl, { left: 100, right: 120, top: 100, bottom: 120 });
  }
  const on = (n, ev, fn, cap) => n?.addEventListener?.(ev, fn, cap);
  const stopEv = (e) => { e.preventDefault(); e.stopPropagation(); };
  const onClk = (n, fn) => on(n, 'click', (e) => { stopEv(e); fn(e); });
  const ap = (p, ...cs) => { for (const c of cs) if (c) p.appendChild(c); return p; };
  const sa = (n, attrs) => {
    if (attrs) for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) n.setAttribute(k, String(v));
    return n;
  };

  function resolveLang(raw, doc, win) {
    const th = G.__agLiteTheme || win?.__agLiteTheme;
    if (th && isFn(th.resolveLang)) return th.resolveLang(raw, doc, win);
    const s = String(raw || '').trim().toLowerCase().replace(/_/g, '-');
    return s === 'zh' || s.startsWith('zh-') || s === 'yue' || s.startsWith('yue-') ? 'zh-CN' : 'en';
  }

  const markOwned = (node) => (node?.setAttribute ? sa(node, NO_TR_ATTRS) : node);

  function el(doc, tag, cls, text, attrs, kids) {
    const node = doc.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    if (tag === 'button') node.type = 'button';
    sa(node, attrs);
    if (kids) ap(node, ...kids);
    return node;
  }

  function makeIcon(doc, name, size = 15) {
    const solid = name === 'moreVert';
    const svg = sa(doc.createElementNS(NS, 'svg'), {
      viewBox: '0 0 24 24', width: size, height: size,
      fill: solid ? 'currentColor' : 'none', stroke: solid ? 'none' : 'currentColor',
      'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true',
    });
    for (const d of ICON_PATHS[name] || []) svg.appendChild(sa(doc.createElementNS(NS, 'path'), { d }));
    return svg;
  }

  function makeIconBtn(doc, icon, size, label, onClick, cls = 'ag-lite-part-icon-btn') {
    const b = el(doc, 'button', cls, null, { 'aria-label': label, title: label }, [makeIcon(doc, icon, size)]);
    onClk(b, () => onClick(b));
    return b;
  }

  function formatRelativeTime(tsMs, nowLabel) {
    if (!tsMs) return '';
    const diffSec = Math.max(0, Math.floor((Date.now() - tsMs) / 1000));
    if (diffSec < 60) return nowLabel || 'now';
    const mins = Math.floor(diffSec / 60);
    if (mins < 60) return `${mins}m`;
    const hrs = Math.floor(mins / 60);
    return hrs < 24 ? `${hrs}h` : `${Math.floor(hrs / 24)}d`;
  }

  function buildRunningDots(doc) {
    return el(doc, 'span', 'ag-lite-part-spinner', null, { 'aria-hidden': 'true', 'data-testid': 'status-loading-spinner' },
      ['0s', '-1.05s', '-0.35s', '-0.7s'].map((d) => {
        const dot = el(doc, 'span', null, null, { 'data-agent-state-dot': '' });
        dot.style.animationDelay = d;
        return dot;
      })
    );
  }

  function positionPopup(win, node, anchorRect, mode = 'below') {
    if (!node || !anchorRect || !win) return;
    const st = node.style;
    st.visibility = 'hidden'; st.left = '0px'; st.top = '0px';
    const r = rectOf(node, { width: 180, height: 140 }), vw = win.innerWidth || 1280, vh = win.innerHeight || 800;
    const max = Math.max, min = Math.min;
    let left, top;
    if (mode === 'beside') {
      left = anchorRect.right + 6;
      if (left + r.width > vw - 8) { const alt = anchorRect.left - r.width - 6; left = alt >= 8 ? alt : max(8, vw - r.width - 8); }
      left = max(8, left);
      top = max(8, min(anchorRect.top - 5, vh - r.height - 8));
    } else {
      left = anchorRect.left + r.width > vw - 8 ? max(8, anchorRect.right - r.width) : anchorRect.left;
      top = anchorRect.bottom + 5;
      if (top + r.height > vh - 8) top = max(8, anchorRect.top - r.height - 5);
    }
    st.left = Math.round(left) + 'px'; st.top = Math.round(top) + 'px'; st.visibility = '';
  }

  function buildPopupMenu(doc, { className = 'ag-lite-part-popup', attrs = null, items = [], onPointerEnter = null, onPointerLeave = null }) {
    const menu = markOwned(el(doc, 'div', className, null, Object.assign({ role: 'menu' }, attrs || {})));
    for (const it of items) {
      if (!it) continue;
      if (it.sep) { ap(menu, el(doc, 'div', 'ag-lite-part-popup-sep', null, { role: 'separator' })); continue; }
      if (it.empty) { ap(menu, el(doc, 'div', 'ag-lite-part-popup-empty', it.empty)); continue; }
      if (it.node) { ap(menu, it.node); continue; }
      const btn = el(doc, 'button', 'ag-lite-part-popup-item' + (it.checked ? ' is-selected' : '') + (it.danger ? ' is-danger' : ''), null, { role: 'menuitem' }, [
        el(doc, 'span', 'ag-lite-part-popup-icon', null, null, [makeIcon(doc, it.icon, it.iconSize || 14)]),
        el(doc, 'span', 'ag-lite-part-popup-label', it.label),
        it.checked ? el(doc, 'span', 'ag-lite-part-popup-check', null, null, [makeIcon(doc, 'check', 14)]) : null,
      ]);
      if (it.disabled) btn.disabled = true;
      if (it.stopPointerDown) on(btn, 'pointerdown', (e) => e.stopPropagation());
      if (it.onPointerEnter) on(btn, 'pointerenter', it.onPointerEnter);
      onClk(btn, () => it.onClick?.());
      ap(menu, btn);
    }
    if (onPointerEnter) on(menu, 'pointerenter', onPointerEnter);
    if (onPointerLeave) on(menu, 'pointerleave', onPointerLeave);
    on(menu, 'pointerdown', (e) => e.stopPropagation());
    return menu;
  }

  function openDialog(doc, { title, mode = 'input', initialValue = '', message = '', labels, cancelLabel, confirmLabel, danger = false, onSubmit, onConfirm, onClose }) {
    const cancelBtn = el(doc, 'button', 'ag-lite-part-btn', cancelLabel || labels?.cancel);
    const okBtn = el(doc, 'button', 'ag-lite-part-btn ' + (danger ? 'ag-lite-part-btn-danger' : 'ag-lite-part-btn-primary'), confirmLabel || labels?.confirm);
    let input = null, errEl = null;
    const submit = () => {
      if (mode === 'confirm') { okBtn.disabled = true; onClose(); onConfirm?.(); return; }
      const res = onSubmit ? onSubmit(input.value) : { ok: true };
      if (res && res.ok === false) { errEl.textContent = res.error || ''; safe(() => input.focus()); return; }
      onClose();
    };
    on(cancelBtn, 'click', onClose);
    on(okBtn, 'click', submit);
    const kids = [el(doc, 'div', 'ag-lite-part-dialog-title', title)];
    if (mode === 'confirm') {
      kids.push(el(doc, 'div', 'ag-lite-part-dialog-msg', message));
    } else {
      input = el(doc, 'input', 'ag-lite-part-dialog-input');
      input.type = 'text'; input.placeholder = labels?.inputPlaceholder || ''; input.maxLength = 60; input.value = initialValue;
      errEl = el(doc, 'div', 'ag-lite-part-dialog-err');
      on(input, 'keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') { e.preventDefault(); submit(); }
        else if (e.key === 'Escape') { e.preventDefault(); onClose(); }
      });
      on(input, 'input', () => { errEl.textContent = ''; });
      kids.push(input, errEl);
    }
    kids.push(el(doc, 'div', 'ag-lite-part-dialog-actions', null, null, [cancelBtn, okBtn]));
    const overlay = markOwned(el(doc, 'div', 'ag-lite-part-dialog-backdrop', null, { role: 'dialog', 'aria-modal': 'true' }, [
      markOwned(el(doc, 'div', 'ag-lite-part-dialog', null, null, kids)),
    ]));
    on(overlay, 'pointerdown', (e) => { if (e.target === overlay) onClose(); });
    ap(doc.body, overlay);
    setTimeout(() => safe(() => { if (input) { input.focus(); input.select(); } else cancelBtn.focus(); }), 16);
    return overlay;
  }
  const openNameDialog = (doc, o) => openDialog(doc, Object.assign({ mode: 'input' }, o));
  const openConfirmDialog = (doc, o) => openDialog(doc, Object.assign({ mode: 'confirm', danger: true }, o));

  function buildProjectBranch(doc, { proj, convs, expanded, activeCid, showAll, labels, onToggleExpand, onProjectOptions, onNewConv, onOpenConv, onToggleShowAll, onConvArchive, onConvContextMenu, onConvDblClick }) {
    const btn = el(doc, 'button', 'ag-lite-part-proj-btn', null, { 'aria-expanded': expanded ? 'true' : 'false' }, [
      el(doc, 'span', 'ag-lite-part-proj-icon', null, null, [makeIcon(doc, expanded ? 'folderOpen' : 'folder', 15)]),
      el(doc, 'span', 'ag-lite-part-proj-name', proj.name),
    ]);
    onClk(btn, () => onToggleExpand(proj.id));
    const acts = el(doc, 'div', 'ag-lite-part-proj-actions', null, null, [
      makeIconBtn(doc, 'moreVert', 14, labels.projectOptions, (b) => onProjectOptions(proj, b)),
      makeIconBtn(doc, 'plus', 14, labels.newConvInProject, () => onNewConv(proj.id)),
    ]);
    const projRow = el(doc, 'div', 'ag-lite-part-proj-row', null, { draggable: 'true' }, [btn, acts]);
    if (onProjectOptions) {
      on(projRow, 'contextmenu', (e) => {
        stopEv(e);
        onProjectOptions(proj, (e?.clientX || e?.clientY) ? e : projRow);
      });
    }
    const convInner = el(doc, 'div', 'ag-lite-part-grid-inner ag-lite-part-conv-list');
    if (expanded) {
      if (convs.length === 0) {
        ap(convInner, el(doc, 'div', 'ag-lite-part-empty ag-lite-part-empty-conv', labels.emptyConvs));
      } else {
        const limit = showAll ? convs.length : Math.min(convs.length, MAX_VISIBLE_CONVS);
        for (let i = 0; i < limit; i++) {
          const c = convs[i], sel = activeCid && c.cascadeId === activeCid ? 'true' : null;
          const timeStr = !c.running ? formatRelativeTime(c.updatedAt, labels.now) : '';
          const meta = el(doc, 'span', 'ag-lite-part-conv-meta', null, null, c.running
            ? [buildRunningDots(doc)]
            : [
                c.unread ? el(doc, 'span', 'ag-lp-ud', null, { 'aria-hidden': 'true' }) : null,
                c.pinned ? el(doc, 'span', 'ag-lite-part-pin', null, null, [makeIcon(doc, 'pin', 11)]) : null,
                timeStr ? el(doc, 'span', 'ag-lite-part-conv-time', timeStr) : null,
              ]);
          const cBtn = el(doc, 'button', 'ag-lite-part-conv-row agy-sidebar-row', null, { 'data-cascade-id': c.cascadeId, 'data-selected': sel, 'data-ag-lite-row-running': c.running ? '1' : null }, [
            el(doc, 'span', 'ag-lite-part-conv-title truncate', c.title, { title: c.title }),
            meta,
          ]);
          const cWrap = el(doc, 'div', 'ag-lp-cw', null, { 'data-cascade-id': c.cascadeId, 'data-selected': sel, 'data-pinned': c.pinned ? 'true' : 'false', 'data-unread': c.unread ? '1' : null }, [cBtn]);
          ap(cWrap, el(doc, 'div', 'ag-lite-part-conv-actions', null, null, [
            makeIconBtn(doc, 'archive', 13, labels.archiveConv, () => onConvArchive?.(c)),
            makeIconBtn(doc, 'moreVert', 13, labels.moreOptions, (anchorBtn) => onConvContextMenu?.(c, proj, cWrap, anchorBtn)),
          ]));
          onClk(cBtn, () => onOpenConv(c.cascadeId));
          if (onConvDblClick) on(cBtn, 'dblclick', (e) => { stopEv(e); onConvDblClick(c, cWrap); });
          if (onConvContextMenu) on(cWrap, 'contextmenu', (e) => { if (ga(cWrap, 'data-editing') === '1') return; stopEv(e); onConvContextMenu(c, proj, cWrap, e); });
          ap(convInner, cWrap);
        }
        if (convs.length > MAX_VISIBLE_CONVS) {
          const moreBtn = el(doc, 'button', 'ag-lite-part-more-convs', showAll ? labels.showLess : `${labels.showMore} (${convs.length - MAX_VISIBLE_CONVS})`);
          onClk(moreBtn, () => onToggleShowAll(proj.id, showAll));
          ap(convInner, moreBtn);
        }
      }
    }
    return el(doc, 'div', 'ag-lite-part-project', null, { 'data-project-id': proj.id, 'data-expanded': expanded ? '1' : '0' }, [
      projRow,
      el(doc, 'div', 'ag-lite-part-grid', null, { 'data-collapsed': expanded ? '0' : '1' }, [convInner]),
    ]);
  }

  const uiApi = {
    STORAGE_KEY,
    STYLE_ID,
    HIDE_STYLE_ID,
    ROOT_ATTR,
    MAX_VISIBLE_CONVS,
    PARTITIONS_CSS,
    I18N,
    safe,
    fmt,
    cssEsc,
    isFn,
    qs,
    ga,
    rectOf,
    resolveAnchorRect,
    on,
    stopEv,
    onClk,
    ap,
    sa,
    resolveLang,
    markOwned,
    el,
    makeIcon,
    makeIconBtn,
    formatRelativeTime,
    buildRunningDots,
    positionPopup,
    buildPopupMenu,
    openNameDialog,
    openConfirmDialog,
    buildProjectBranch,
  };
  G.__agLitePartitionsUi = uiApi;
  if (typeof window !== 'undefined') window.__agLitePartitionsUi = uiApi;
  if (typeof module === 'object' && module.exports) module.exports = uiApi;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
