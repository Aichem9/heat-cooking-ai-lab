-- 발열 조리 설계자 (고등학교 [10통과2-01-05]) Supabase 스키마 v2
-- 교사 계정(API 키 1회 등록) · 수업별 AI 켜기/끄기 · AI 질문 교사 검토 대기열 · 모둠/모둠 자료실 · 오개념 분류 리포트 · 동의 기록
-- 공용으로 쓰는 public.app_config(server_secret)와 public._check_secret()이 먼저 있어야 한다.
-- 처음부터 만드는 경우:
-- create table public.app_config (key text primary key, value text not null);
-- alter table public.app_config enable row level security;
-- insert into public.app_config values ('server_secret', encode(gen_random_bytes(32), 'hex'));
-- create function public._check_secret(p_secret text) returns void language plpgsql security definer set search_path = public as $$
-- begin if p_secret is null or p_secret <> (select value from public.app_config where key = 'server_secret') then raise exception 'forbidden' using errcode = '42501'; end if; end $$;

create table public.hc_teachers (
  id uuid primary key default gen_random_uuid(),
  login_id text unique not null,
  pw_hash text not null,
  name text,
  anthropic_key_enc text,
  ai_model text not null default 'claude-sonnet-5-5',
  created_at timestamptz not null default now(),
  last_login timestamptz
);
create table public.hc_classes (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.hc_teachers(id) on delete cascade,
  code text unique not null,
  title text not null,
  teacher_school text,
  ai_enabled boolean not null default false,         -- 수업마다 AI 켜기/끄기
  feedback_limit int not null default 10,
  review_mode boolean not null default true,         -- AI 질문을 교사가 검토한 뒤 학생에게 공개
  work_mode text not null default 'individual' check (work_mode in ('individual','group')),
  group_lock boolean not null default false,         -- 참이면 학생이 모둠을 바꿀 수 없음
  is_open boolean not null default true,
  steps text[] not null default array['e','a','b','bc','c','f'],
  goal text not null default 'ramen',
  created_at timestamptz not null default now(),
  last_activity timestamptz not null default now()
);
create table public.hc_groups (
  id bigint generated always as identity primary key,
  class_id uuid not null references public.hc_classes(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (class_id, name)
);
create table public.hc_students (
  id bigint generated always as identity primary key,
  class_id uuid not null references public.hc_classes(id) on delete cascade,
  school text not null,
  student_no text not null,
  group_id bigint references public.hc_groups(id) on delete set null,
  consent_at timestamptz,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  unique (class_id, school, student_no)
);
create table public.hc_progress (
  student_id bigint not null references public.hc_students(id) on delete cascade,
  step text not null,
  status text not null check (status in ('started','done')),
  started_at timestamptz not null default now(),
  done_at timestamptz,
  primary key (student_id, step)
);
create table public.hc_runs (
  id bigint generated always as identity primary key,
  student_id bigint not null references public.hc_students(id) on delete cascade,
  source text not null check (source in ('real','sim','verify')),
  cao_g numeric not null,
  water_g numeric not null,
  series jsonb not null,
  created_at timestamptz not null default now()
);
create table public.hc_events (
  id bigint generated always as identity primary key,
  student_id bigint not null references public.hc_students(id) on delete cascade,
  step text not null,
  data jsonb,
  created_at timestamptz not null default now()
);
create table public.hc_reports (
  id bigint generated always as identity primary key,
  student_id bigint not null references public.hc_students(id) on delete cascade,
  body jsonb not null,
  ai_draft text,                                     -- AI가 만든 질문 원문
  ai_question text,                                  -- 학생에게 보이는 질문(교사 승인·수정본)
  q_status text not null default 'none' check (q_status in ('none','pending','approved','rejected')),
  q_edited boolean not null default false,
  q_reviewed_at timestamptz,
  model text,
  created_at timestamptz not null default now()
);
create table public.hc_reviews (
  student_id bigint primary key references public.hc_students(id) on delete cascade,
  rubric jsonb,
  comment text,
  reviewed_at timestamptz not null default now()
);
create table public.hc_group_posts (
  id bigint generated always as identity primary key,
  group_id bigint not null references public.hc_groups(id) on delete cascade,
  student_id bigint references public.hc_students(id) on delete set null,
  kind text not null check (kind in ('note','link','run','model','design','report')),
  title text,
  body jsonb not null,
  created_at timestamptz not null default now()
);
create table public.hc_misc_reports (
  id bigint generated always as identity primary key,
  class_id uuid not null references public.hc_classes(id) on delete cascade,
  source text not null,
  n int not null,
  result jsonb not null,
  model text,
  created_at timestamptz not null default now()
);
create index on public.hc_classes(teacher_id);
create index on public.hc_students(class_id);
create index on public.hc_runs(student_id);
create index on public.hc_events(student_id, created_at desc);
create index on public.hc_reports(student_id, created_at desc);
create index on public.hc_group_posts(group_id, created_at desc);
create index on public.hc_misc_reports(class_id, created_at desc);
alter table public.hc_teachers enable row level security;
alter table public.hc_classes enable row level security;
alter table public.hc_groups enable row level security;
alter table public.hc_students enable row level security;
alter table public.hc_progress enable row level security;
alter table public.hc_runs enable row level security;
alter table public.hc_events enable row level security;
alter table public.hc_reports enable row level security;
alter table public.hc_reviews enable row level security;
alter table public.hc_group_posts enable row level security;
alter table public.hc_misc_reports enable row level security;
revoke all on public.hc_teachers, public.hc_classes, public.hc_groups, public.hc_students, public.hc_progress, public.hc_runs,
  public.hc_events, public.hc_reports, public.hc_reviews, public.hc_group_posts, public.hc_misc_reports from anon, authenticated;

-- ===================== 교사 계정 =====================
create or replace function public.hc_api_teacher_register(p_secret text, p_login text, p_pw_hash text, p_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  perform public._check_secret(p_secret);
  if exists (select 1 from public.hc_teachers where login_id = lower(p_login)) then return null; end if;
  insert into public.hc_teachers(login_id, pw_hash, name) values (lower(p_login), p_pw_hash, nullif(left(p_name, 40), '')) returning id into v_id;
  return v_id;
end $$;

create or replace function public.hc_api_teacher_get(p_secret text, p_login text, p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public._check_secret(p_secret);
  return (select to_jsonb(t) from public.hc_teachers t where (p_id is not null and t.id = p_id) or (p_id is null and t.login_id = lower(p_login)));
end $$;

create or replace function public.hc_api_teacher_update(p_secret text, p_id uuid, p jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public._check_secret(p_secret);
  update public.hc_teachers set
    pw_hash = coalesce(p->>'pw_hash', pw_hash),
    name = case when p ? 'name' then nullif(left(p->>'name', 40), '') else name end,
    anthropic_key_enc = case when p ? 'anthropic_key_enc' then p->>'anthropic_key_enc' else anthropic_key_enc end,
    ai_model = coalesce(p->>'ai_model', ai_model),
    last_login = case when (p->>'touch') = 'true' then now() else last_login end
  where id = p_id;
end $$;

create or replace function public.hc_api_teacher_delete(p_secret text, p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public._check_secret(p_secret);
  delete from public.hc_teachers where id = p_id;
end $$;

-- 보유 기간이 지난 수업 파기(마지막 활동 후 1년)
create or replace function public.hc_api_purge_expired(p_secret text)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform public._check_secret(p_secret);
  delete from public.hc_classes where last_activity < now() - interval '365 days';
  get diagnostics n = row_count;
  return n;
end $$;

-- ===================== 수업 =====================
create or replace function public.hc_api_class_create(p_secret text, p_teacher uuid, p_title text, p_school text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_code text; v_id uuid; alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; i int;
begin
  perform public._check_secret(p_secret);
  loop
    v_code := '';
    for i in 1..6 loop v_code := v_code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1); end loop;
    exit when not exists (select 1 from public.hc_classes where code = v_code);
  end loop;
  insert into public.hc_classes(teacher_id, code, title, teacher_school)
  values (p_teacher, v_code, left(p_title, 60), nullif(left(p_school, 60), '')) returning id into v_id;
  return jsonb_build_object('id', v_id, 'code', v_code);
end $$;

-- 수업 + 교사의 키·모델(학생 요청에서 AI 호출용)
create or replace function public.hc_api_class_get(p_secret text, p_code text, p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public._check_secret(p_secret);
  return (select to_jsonb(c) || jsonb_build_object('t_key', t.anthropic_key_enc, 't_model', t.ai_model)
          from public.hc_classes c join public.hc_teachers t on t.id = c.teacher_id
          where (p_id is not null and c.id = p_id) or (p_id is null and c.code = upper(trim(p_code))));
end $$;

create or replace function public.hc_api_class_list(p_secret text, p_teacher uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public._check_secret(p_secret);
  return coalesce((select jsonb_agg(x order by x.created_at desc) from (
    select c.id, c.code, c.title, c.teacher_school, c.ai_enabled, c.is_open, c.work_mode, c.created_at, c.last_activity,
      (select count(*) from public.hc_students s where s.class_id = c.id) as n_students,
      (select count(*) from public.hc_reports r join public.hc_students s on s.id = r.student_id where s.class_id = c.id and r.q_status = 'pending') as n_pending
    from public.hc_classes c where c.teacher_id = p_teacher) x), '[]'::jsonb);
end $$;

create or replace function public.hc_api_class_update(p_secret text, p_id uuid, p jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public._check_secret(p_secret);
  update public.hc_classes set
    title = coalesce(left(p->>'title', 60), title),
    ai_enabled = coalesce((p->>'ai_enabled')::boolean, ai_enabled),
    feedback_limit = coalesce((p->>'feedback_limit')::int, feedback_limit),
    review_mode = coalesce((p->>'review_mode')::boolean, review_mode),
    work_mode = coalesce(p->>'work_mode', work_mode),
    group_lock = coalesce((p->>'group_lock')::boolean, group_lock),
    is_open = coalesce((p->>'is_open')::boolean, is_open),
    steps = case when p ? 'steps' then array(select jsonb_array_elements_text(p->'steps')) else steps end,
    goal = coalesce(p->>'goal', goal)
  where id = p_id;
end $$;

create or replace function public.hc_api_class_delete(p_secret text, p_class_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public._check_secret(p_secret);
  delete from public.hc_classes where id = p_class_id;
end $$;

-- ===================== 모둠 =====================
create or replace function public.hc_api_groups(p_secret text, p_class_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public._check_secret(p_secret);
  return coalesce((select jsonb_agg(g order by g.id) from (
    select gr.id, gr.name, (select count(*) from public.hc_students s where s.group_id = gr.id) as n
    from public.hc_groups gr where gr.class_id = p_class_id) g), '[]'::jsonb);
end $$;

create or replace function public.hc_api_group_make(p_secret text, p_class_id uuid, p_names jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform public._check_secret(p_secret);
  insert into public.hc_groups(class_id, name)
  select p_class_id, left(trim(x), 30) from jsonb_array_elements_text(p_names) x where trim(x) <> ''
  on conflict (class_id, name) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.hc_api_group_edit(p_secret text, p_class_id uuid, p_gid bigint, p_name text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public._check_secret(p_secret);
  if p_name is null then delete from public.hc_groups where id = p_gid and class_id = p_class_id;
  else update public.hc_groups set name = left(trim(p_name), 30) where id = p_gid and class_id = p_class_id; end if;
end $$;

-- 학생의 모둠 정하기(교사 배정 또는 학생 선택). p_gid가 null이면 개인으로
create or replace function public.hc_api_group_assign(p_secret text, p_class_id uuid, p_sid bigint, p_gid bigint)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  perform public._check_secret(p_secret);
  if p_gid is not null and not exists (select 1 from public.hc_groups where id = p_gid and class_id = p_class_id) then return false; end if;
  update public.hc_students set group_id = p_gid where id = p_sid and class_id = p_class_id;
  return found;
end $$;

create or replace function public.hc_api_group_posts(p_secret text, p_gid bigint, p_sid bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public._check_secret(p_secret);
  return coalesce((select jsonb_agg(x order by x.created_at desc) from (
    select p.id, p.kind, p.title, p.body, p.created_at, (p.student_id = p_sid) as mine, right(s.student_no, 2) as who
    from public.hc_group_posts p left join public.hc_students s on s.id = p.student_id
    where p.group_id = p_gid order by p.created_at desc limit 100) x), '[]'::jsonb);
end $$;

create or replace function public.hc_api_group_post(p_secret text, p_sid bigint, p_kind text, p_title text, p_body jsonb)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_gid bigint; v_id bigint;
begin
  perform public._check_secret(p_secret);
  select group_id into v_gid from public.hc_students where id = p_sid;
  if v_gid is null then return null; end if;
  insert into public.hc_group_posts(group_id, student_id, kind, title, body) values (v_gid, p_sid, p_kind, left(p_title, 80), p_body) returning id into v_id;
  return v_id;
end $$;

create or replace function public.hc_api_group_post_delete(p_secret text, p_sid bigint, p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public._check_secret(p_secret);
  delete from public.hc_group_posts where id = p_id and student_id = p_sid;
end $$;

-- ===================== 학생 =====================
create or replace function public.hc_api_student_join(p_secret text, p_class_id uuid, p_school text, p_no text)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  perform public._check_secret(p_secret);
  insert into public.hc_students(class_id, school, student_no, consent_at) values (p_class_id, left(p_school, 40), left(p_no, 20), now())
  on conflict (class_id, school, student_no) do update set last_seen = now(), consent_at = now()
  returning id into v_id;
  update public.hc_classes set last_activity = now() where id = p_class_id;
  return v_id;
end $$;

create or replace function public.hc_api_student_delete(p_secret text, p_class_id uuid, p_ids bigint[])
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform public._check_secret(p_secret);
  delete from public.hc_students where class_id = p_class_id and id = any(p_ids);
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.hc_api_progress(p_secret text, p_sid bigint, p_step text, p_status text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public._check_secret(p_secret);
  insert into public.hc_progress(student_id, step, status, done_at)
  values (p_sid, p_step, p_status, case when p_status = 'done' then now() end)
  on conflict (student_id, step) do update set
    status = case when public.hc_progress.status = 'done' then 'done' else excluded.status end,
    done_at = coalesce(public.hc_progress.done_at, excluded.done_at);
  update public.hc_students set last_seen = now() where id = p_sid;
end $$;

create or replace function public.hc_api_save_run(p_secret text, p_sid bigint, p_source text, p_cao numeric, p_water numeric, p_series jsonb)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  perform public._check_secret(p_secret);
  insert into public.hc_runs(student_id, source, cao_g, water_g, series) values (p_sid, p_source, p_cao, p_water, p_series) returning id into v_id;
  update public.hc_students set last_seen = now() where id = p_sid;
  return v_id;
end $$;

-- 학생이 잘못 저장한 내 측정 지우기(자기 것만)
create or replace function public.hc_api_run_delete(p_secret text, p_sid bigint, p_rid bigint)
returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform public._check_secret(p_secret);
  delete from public.hc_runs where id = p_rid and student_id = p_sid;
  get diagnostics n = row_count;
  return n > 0;
end $$;

-- 학급 측정값(식별 정보 없이) + 내 것/우리 모둠 것 표시
create or replace function public.hc_api_class_runs(p_secret text, p_class_id uuid, p_sid bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_gid bigint;
begin
  perform public._check_secret(p_secret);
  select group_id into v_gid from public.hc_students where id = p_sid;
  return coalesce((select jsonb_agg(x order by x.created_at) from (
    select r.id, r.source, r.cao_g, r.water_g, r.series, r.created_at, (r.student_id = p_sid) as mine,
      (v_gid is not null and s.group_id = v_gid) as mygroup
    from public.hc_runs r join public.hc_students s on s.id = r.student_id where s.class_id = p_class_id order by r.created_at limit 400) x), '[]'::jsonb);
end $$;

create or replace function public.hc_api_save_event(p_secret text, p_sid bigint, p_step text, p_data jsonb)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  perform public._check_secret(p_secret);
  insert into public.hc_events(student_id, step, data) values (p_sid, left(p_step, 10), p_data) returning id into v_id;
  update public.hc_students set last_seen = now() where id = p_sid;
  return v_id;
end $$;

create or replace function public.hc_api_save_report(p_secret text, p_sid bigint, p_body jsonb, p_draft text, p_status text, p_model text)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  perform public._check_secret(p_secret);
  insert into public.hc_reports(student_id, body, ai_draft, ai_question, q_status, model)
  values (p_sid, p_body, p_draft, case when p_status = 'approved' then p_draft end, p_status, p_model) returning id into v_id;
  update public.hc_students set last_seen = now() where id = p_sid;
  return v_id;
end $$;

create or replace function public.hc_api_count_reports_today(p_secret text, p_sid bigint)
returns int language plpgsql security definer set search_path = public as $$
begin
  perform public._check_secret(p_secret);
  return (select count(*) from public.hc_reports where student_id = p_sid and ai_draft is not null and created_at > now() - interval '1 day');
end $$;

-- 학생 본인 상태: 교사 승인 전 AI 질문은 내보내지 않음
create or replace function public.hc_api_my_state(p_secret text, p_sid bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public._check_secret(p_secret);
  return jsonb_build_object(
    'progress', coalesce((select jsonb_agg(p) from (select step, status, started_at, done_at from public.hc_progress where student_id = p_sid) p), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(e order by e.created_at desc) from (select id, step, data, created_at from public.hc_events where student_id = p_sid order by created_at desc limit 60) e), '[]'::jsonb),
    'reports', coalesce((select jsonb_agg(f order by f.created_at desc) from (
        select id, body, q_status, case when q_status = 'approved' then ai_question end as ai_question, created_at
        from public.hc_reports where student_id = p_sid order by created_at desc limit 30) f), '[]'::jsonb),
    'review', (select to_jsonb(v) from (select rubric, comment, reviewed_at from public.hc_reviews where student_id = p_sid) v),
    'group', (select to_jsonb(g) from (select gr.id, gr.name from public.hc_students s join public.hc_groups gr on gr.id = s.group_id where s.id = p_sid) g));
end $$;

-- ===================== 교사 화면 =====================
create or replace function public.hc_api_teacher_data(p_secret text, p_class_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public._check_secret(p_secret);
  return jsonb_build_object(
    'students', coalesce((select jsonb_agg(s order by s.school, s.student_no) from (select id, school, student_no, group_id, consent_at, created_at, last_seen from public.hc_students where class_id = p_class_id) s), '[]'::jsonb),
    'groups', coalesce((select jsonb_agg(g order by g.id) from (select id, name from public.hc_groups where class_id = p_class_id) g), '[]'::jsonb),
    'progress', coalesce((select jsonb_agg(p) from (select p.* from public.hc_progress p join public.hc_students s on s.id = p.student_id where s.class_id = p_class_id) p), '[]'::jsonb),
    'runs', coalesce((select jsonb_agg(x order by x.created_at desc) from (select r.id, r.student_id, r.source, r.cao_g, r.water_g, r.series, r.created_at, s.school, s.student_no, s.group_id from public.hc_runs r join public.hc_students s on s.id = r.student_id where s.class_id = p_class_id) x), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(x order by x.created_at desc) from (select e.*, s.school, s.student_no from public.hc_events e join public.hc_students s on s.id = e.student_id where s.class_id = p_class_id) x), '[]'::jsonb),
    'reports', coalesce((select jsonb_agg(x order by x.created_at desc) from (select f.*, s.school, s.student_no from public.hc_reports f join public.hc_students s on s.id = f.student_id where s.class_id = p_class_id) x), '[]'::jsonb),
    'reviews', coalesce((select jsonb_agg(v) from (select v.* from public.hc_reviews v join public.hc_students s on s.id = v.student_id where s.class_id = p_class_id) v), '[]'::jsonb),
    'posts', coalesce((select jsonb_agg(x order by x.created_at desc) from (select p.*, s.student_no from public.hc_group_posts p join public.hc_groups g on g.id = p.group_id left join public.hc_students s on s.id = p.student_id where g.class_id = p_class_id order by p.created_at desc limit 300) x), '[]'::jsonb),
    'misc', coalesce((select jsonb_agg(x order by x.created_at desc) from (select * from public.hc_misc_reports where class_id = p_class_id order by created_at desc limit 20) x), '[]'::jsonb));
end $$;

-- AI 질문 검토: approve(수정 가능) / reject
create or replace function public.hc_api_queue_decide(p_secret text, p_class_id uuid, p_rid bigint, p_status text, p_text text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  perform public._check_secret(p_secret);
  update public.hc_reports r set
    q_status = p_status,
    ai_question = case when p_status = 'approved' then left(coalesce(nullif(trim(p_text), ''), r.ai_draft), 2000) else null end,
    q_edited = (p_status = 'approved' and nullif(trim(p_text), '') is not null and trim(p_text) <> coalesce(r.ai_draft, '')),
    q_reviewed_at = now()
  from public.hc_students s
  where r.id = p_rid and s.id = r.student_id and s.class_id = p_class_id;
  return found;
end $$;

create or replace function public.hc_api_save_review(p_secret text, p_class_id uuid, p_sid bigint, p_rubric jsonb, p_comment text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public._check_secret(p_secret);
  if not exists (select 1 from public.hc_students where id = p_sid and class_id = p_class_id) then raise exception 'not found'; end if;
  insert into public.hc_reviews(student_id, rubric, comment) values (p_sid, p_rubric, left(p_comment, 2000))
  on conflict (student_id) do update set rubric = excluded.rubric, comment = excluded.comment, reviewed_at = now();
end $$;

-- 오개념 분류용 응답: 학생 식별 정보 없이 학생마다 최근 1건
-- p_source: 'e'(진단), 'c'(편향 설명), 'f'(보고서 과학적 설명)
create or replace function public.hc_api_misc_answers(p_secret text, p_class_id uuid, p_source text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public._check_secret(p_secret);
  if p_source = 'f' then
    return coalesce((select jsonb_agg(jsonb_build_object('science', x.body->'science', 'limits', x.body->'limits')) from (
      select distinct on (r.student_id) r.body from public.hc_reports r join public.hc_students s on s.id = r.student_id
      where s.class_id = p_class_id order by r.student_id, r.created_at desc) x), '[]'::jsonb);
  end if;
  return coalesce((select jsonb_agg(x.data) from (
    select distinct on (e.student_id) e.data from public.hc_events e join public.hc_students s on s.id = e.student_id
    where s.class_id = p_class_id and e.step = p_source order by e.student_id, e.created_at desc) x), '[]'::jsonb);
end $$;

create or replace function public.hc_api_misc_save(p_secret text, p_class_id uuid, p_source text, p_n int, p_result jsonb, p_model text)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  perform public._check_secret(p_secret);
  insert into public.hc_misc_reports(class_id, source, n, result, model) values (p_class_id, p_source, p_n, p_result, p_model) returning id into v_id;
  return v_id;
end $$;

revoke all on function public.hc_api_teacher_register, public.hc_api_teacher_get, public.hc_api_teacher_update, public.hc_api_teacher_delete,
  public.hc_api_purge_expired, public.hc_api_class_create, public.hc_api_class_get, public.hc_api_class_list, public.hc_api_class_update,
  public.hc_api_class_delete, public.hc_api_groups, public.hc_api_group_make, public.hc_api_group_edit, public.hc_api_group_assign,
  public.hc_api_group_posts, public.hc_api_group_post, public.hc_api_group_post_delete, public.hc_api_student_join, public.hc_api_student_delete,
  public.hc_api_progress, public.hc_api_save_run, public.hc_api_run_delete, public.hc_api_class_runs, public.hc_api_save_event, public.hc_api_save_report,
  public.hc_api_count_reports_today, public.hc_api_my_state, public.hc_api_teacher_data, public.hc_api_queue_decide, public.hc_api_save_review,
  public.hc_api_misc_answers, public.hc_api_misc_save from public;
grant execute on function public.hc_api_teacher_register, public.hc_api_teacher_get, public.hc_api_teacher_update, public.hc_api_teacher_delete,
  public.hc_api_purge_expired, public.hc_api_class_create, public.hc_api_class_get, public.hc_api_class_list, public.hc_api_class_update,
  public.hc_api_class_delete, public.hc_api_groups, public.hc_api_group_make, public.hc_api_group_edit, public.hc_api_group_assign,
  public.hc_api_group_posts, public.hc_api_group_post, public.hc_api_group_post_delete, public.hc_api_student_join, public.hc_api_student_delete,
  public.hc_api_progress, public.hc_api_save_run, public.hc_api_run_delete, public.hc_api_class_runs, public.hc_api_save_event, public.hc_api_save_report,
  public.hc_api_count_reports_today, public.hc_api_my_state, public.hc_api_teacher_data, public.hc_api_queue_decide, public.hc_api_save_review,
  public.hc_api_misc_answers, public.hc_api_misc_save to anon, authenticated;
-- 학생 질문(화면 캡처 선택) ↔ 교사 답변
create table if not exists public.hc_messages (
  id bigint generated always as identity primary key,
  student_id bigint not null references public.hc_students(id) on delete cascade,
  step text,
  body text not null,
  image text,
  reply text,
  replied_at timestamptz,
  seen_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists hc_messages_student on public.hc_messages(student_id);
alter table public.hc_messages enable row level security;
revoke all on public.hc_messages from anon, authenticated;

create or replace function public.hc_api_msg_send(p_secret text, p_sid bigint, p_step text, p_body text, p_image text)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  perform public._check_secret(p_secret);
  if (select count(*) from public.hc_messages where student_id = p_sid and created_at > now() - interval '1 hour') >= 20 then return null; end if;
  insert into public.hc_messages(student_id, step, body, image) values (p_sid, p_step, p_body, p_image) returning id into v_id;
  update public.hc_students set last_seen = now() where id = p_sid;
  return v_id;
end $$;

create or replace function public.hc_api_msg_mine(p_secret text, p_sid bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  perform public._check_secret(p_secret);
  v := coalesce((select jsonb_agg(m order by m.created_at desc) from (select id, step, body, (image is not null) as has_image, reply, replied_at, seen_at, created_at from public.hc_messages where student_id = p_sid order by created_at desc limit 30) m), '[]'::jsonb);
  update public.hc_messages set seen_at = now() where student_id = p_sid and reply is not null and seen_at is null;
  return v;
end $$;

create or replace function public.hc_api_msg_list(p_secret text, p_class_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public._check_secret(p_secret);
  return coalesce((select jsonb_agg(x order by x.created_at desc) from (
    select m.id, m.student_id, m.step, m.body, (m.image is not null) as has_image, m.reply, m.replied_at, m.created_at, s.school, s.student_no
    from public.hc_messages m join public.hc_students s on s.id = m.student_id where s.class_id = p_class_id order by m.created_at desc limit 200) x), '[]'::jsonb);
end $$;

create or replace function public.hc_api_msg_image(p_secret text, p_class_id uuid, p_mid bigint)
returns text language plpgsql security definer set search_path = public as $$
begin
  perform public._check_secret(p_secret);
  return (select m.image from public.hc_messages m join public.hc_students s on s.id = m.student_id where m.id = p_mid and s.class_id = p_class_id);
end $$;

create or replace function public.hc_api_msg_reply(p_secret text, p_class_id uuid, p_mid bigint, p_reply text)
returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform public._check_secret(p_secret);
  update public.hc_messages m set reply = p_reply, replied_at = now(), seen_at = null
    from public.hc_students s where s.id = m.student_id and m.id = p_mid and s.class_id = p_class_id;
  get diagnostics n = row_count;
  return n > 0;
end $$;

revoke all on function public.hc_api_msg_send(text,bigint,text,text,text), public.hc_api_msg_mine(text,bigint), public.hc_api_msg_list(text,uuid), public.hc_api_msg_image(text,uuid,bigint), public.hc_api_msg_reply(text,uuid,bigint,text) from public;
grant execute on function public.hc_api_msg_send(text,bigint,text,text,text), public.hc_api_msg_mine(text,bigint), public.hc_api_msg_list(text,uuid), public.hc_api_msg_image(text,uuid,bigint), public.hc_api_msg_reply(text,uuid,bigint,text) to anon, authenticated;
