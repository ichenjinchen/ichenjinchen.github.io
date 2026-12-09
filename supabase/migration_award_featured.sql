-- 封面精选（featured）：跨分类挑出的“吸睛”荣誉，主要给幻灯片封面用，数量应少（建议 3–6 条）。
-- 与 show_in_resume（激活：能否进简历/幻灯片）、is_pinned（置顶：在同类里排最前）、
-- highlight（金标：A4 右侧金色标签）是四件互不替代的事。
alter table public.awards add column if not exists is_featured boolean not null default false;

comment on column public.awards.is_featured is '封面精选：显示在幻灯片封面（及其他封面位）的全局精选荣誉';

create index if not exists awards_is_featured_idx
  on public.awards (is_featured)
  where is_featured;
