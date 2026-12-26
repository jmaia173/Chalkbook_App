create table profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null,
  role text not null check (role in ('teacher','student'))
);
create table classes (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null default auth.uid() references profiles,
  name text not null,
  join_code text not null unique default substr(gen_random_uuid()::text,1,8)
);
create table enrollments (
  class_id uuid references classes on delete cascade,
  student_id uuid references profiles on delete cascade,
  primary key (class_id, student_id)
);
create function new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles values (new.id, new.raw_user_meta_data->>'name', new.raw_user_meta_data->>'role');
  return new;
end $$;
create trigger on_signup after insert on auth.users for each row execute function new_user();
create function owns_class(c uuid) returns boolean language sql security definer set search_path = public as
$$ select exists(select 1 from classes where id=c and teacher_id=auth.uid()) $$;
create function in_class(c uuid) returns boolean language sql security definer set search_path = public as
$$ select exists(select 1 from enrollments where class_id=c and student_id=auth.uid()) $$;
create function teaches(s uuid) returns boolean language sql security definer set search_path = public as
$$ select exists(select 1 from enrollments e join classes c on c.id=e.class_id where e.student_id=s and c.teacher_id=auth.uid()) $$;
create function join_class(code text) returns void language sql security definer set search_path = public as
$$ insert into enrollments select id, auth.uid() from classes where join_code=code on conflict do nothing $$;
alter table profiles enable row level security;
alter table classes enable row level security;
alter table enrollments enable row level security;
create policy p_read on profiles for select using (id=auth.uid() or teaches(id));
create policy c_teacher on classes for all using (teacher_id=auth.uid())
  with check (teacher_id=auth.uid() and exists(select 1 from profiles where id=auth.uid() and role='teacher'));
create policy c_student on classes for select using (in_class(id));
create policy e_read on enrollments for select using (student_id=auth.uid() or owns_class(class_id));
grant select on profiles, enrollments to authenticated;
grant select, insert, update, delete on classes to authenticated;
