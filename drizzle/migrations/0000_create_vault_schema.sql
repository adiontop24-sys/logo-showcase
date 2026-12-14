create type public.app_role as enum ('admin', 'moderator', 'user');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;
create policy "Users read their own roles" on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

create table public.moderator_allowlist (email text primary key);
grant all on public.moderator_allowlist to service_role;
alter table public.moderator_allowlist enable row level security;
insert into public.moderator_allowlist (email) values ('adityanegi076@gmail.com');

create or replace function public.grant_moderator_on_confirm()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.email_confirmed_at is not null
     and exists (select 1 from public.moderator_allowlist a where lower(a.email) = lower(new.email)) then
    insert into public.user_roles (user_id, role) values (new.id, 'admin')
    on conflict (user_id, role) do nothing;
  end if;
  return new;
end $$;
revoke execute on function public.grant_moderator_on_confirm() from public, anon, authenticated;
create trigger grant_moderator_on_confirm
  after insert or update of email_confirmed_at on auth.users
  for each row execute function public.grant_moderator_on_confirm();

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null check (char_length(name) between 1 and 120),
  code text not null default '' check (char_length(code) <= 30),
  branch text not null,
  year integer not null check (year between 1 and 4),
  upcoming_exam boolean not null default false,
  created_at timestamptz not null default now()
);
create index subjects_branch_year_idx on public.subjects (branch, year);
grant select on public.subjects to anon;
grant select, insert, update, delete on public.subjects to authenticated;
grant all on public.subjects to service_role;
alter table public.subjects enable row level security;
create policy "Anyone can view subjects" on public.subjects for select to anon using (true);
create policy "Signed-in can view subjects" on public.subjects for select to authenticated using (true);
create policy "Moderators add subjects" on public.subjects for insert to authenticated
  with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Moderators edit subjects" on public.subjects for update to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')))
  with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Moderators delete subjects" on public.subjects for delete to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')));

create type public.resource_type as enum ('notes', 'pyq', 'assignment', 'cheatsheet');
create type public.resource_status as enum ('pending', 'approved', 'rejected');

create table public.resources (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  type public.resource_type not null,
  title text not null check (char_length(title) between 1 and 200),
  unit integer check (unit between 1 and 5),
  exam_type text check (exam_type in ('CT', 'Sem')),
  exam_year integer check (exam_year between 2000 and 2100),
  frequency_tag text check (char_length(frequency_tag) <= 40),
  assignment_label text check (char_length(assignment_label) <= 40),
  solved boolean,
  content_md text check (char_length(content_md) <= 100000),
  file_bucket text not null default 'resources' check (file_bucket in ('resources', 'submissions')),
  file_path text check (char_length(file_path) <= 300),
  external_url text check (char_length(external_url) <= 500),
  composer_name text not null check (char_length(composer_name) between 1 and 80),
  composer_branch text not null default '' check (char_length(composer_branch) <= 60),
  composer_year text not null default '' check (char_length(composer_year) <= 20),
  composer_social text check (char_length(composer_social) <= 300),
  status public.resource_status not null default 'pending',
  created_at timestamptz not null default now()
);
create index resources_subject_idx on public.resources (subject_id, status, type);
create index resources_status_idx on public.resources (status, created_at desc);
grant select, insert on public.resources to anon;
grant select, insert, update, delete on public.resources to authenticated;
grant all on public.resources to service_role;
alter table public.resources enable row level security;
create policy "Anyone can view approved resources" on public.resources for select to anon
  using (status = 'approved');
create policy "Signed-in view approved, moderators view all" on public.resources for select to authenticated
  using (status = 'approved' or (select public.has_role((select auth.uid()), 'admin')));
create policy "Guests submit pending resources" on public.resources for insert to anon
  with check (status = 'pending' and content_md is null
    and (file_path is null or file_bucket = 'submissions'));
create policy "Signed-in submit pending, moderators publish" on public.resources for insert to authenticated
  with check ((status = 'pending' and content_md is null and (file_path is null or file_bucket = 'submissions'))
    or (select public.has_role((select auth.uid()), 'admin')));
create policy "Moderators edit resources" on public.resources for update to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')))
  with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Moderators delete resources" on public.resources for delete to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')));

create table public.site_settings (
  id boolean primary key default true check (id),
  ads_enabled boolean not null default true
);
grant select on public.site_settings to anon;
grant select, update on public.site_settings to authenticated;
grant all on public.site_settings to service_role;
alter table public.site_settings enable row level security;
create policy "Anyone can read settings" on public.site_settings for select to anon using (true);
create policy "Signed-in can read settings" on public.site_settings for select to authenticated using (true);
create policy "Moderators change settings" on public.site_settings for update to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')))
  with check ((select public.has_role((select auth.uid()), 'admin')));
insert into public.site_settings (id, ads_enabled) values (true, true);

-- Files
create policy "Anyone can open published files" on storage.objects for select to anon
  using (bucket_id = 'resources');
create policy "Signed-in open published files, moderators open submissions" on storage.objects for select to authenticated
  using (bucket_id = 'resources'
    or (bucket_id = 'submissions' and (select public.has_role((select auth.uid()), 'admin'))));
create policy "Guests upload submission files" on storage.objects for insert to anon
  with check (bucket_id = 'submissions');
create policy "Signed-in upload submissions, moderators publish files" on storage.objects for insert to authenticated
  with check (bucket_id = 'submissions'
    or (bucket_id = 'resources' and (select public.has_role((select auth.uid()), 'admin'))));
create policy "Moderators replace files" on storage.objects for update to authenticated
  using (bucket_id in ('resources', 'submissions') and (select public.has_role((select auth.uid()), 'admin')))
  with check (bucket_id in ('resources', 'submissions') and (select public.has_role((select auth.uid()), 'admin')));
create policy "Moderators delete files" on storage.objects for delete to authenticated
  using (bucket_id in ('resources', 'submissions') and (select public.has_role((select auth.uid()), 'admin')));

-- Starter content
insert into public.subjects (slug, name, code, branch, year, upcoming_exam) values
  ('c-programming', 'C Programming', 'TCS-101', 'common', 1, true),
  ('engineering-chemistry', 'Engineering Chemistry', 'TCH-101', 'common', 1, false),
  ('engineering-physics', 'Engineering Physics', 'TPH-101', 'common', 1, true),
  ('vector-calculus', 'Vector Calculus', 'TMA-102', 'common', 1, false),
  ('intro-machine-learning', 'Introduction to Machine Learning', 'TAI-301', 'cse-aiml', 2, false),
  ('manufacturing-processes', 'Manufacturing Processes', 'TMF-201', 'mfg', 2, false),
  ('biochemistry', 'Biochemistry', 'TBT-201', 'biotech', 2, false);

with c(idx, name, branch, yr, social) as (values
  (1, 'Aarav Negi', 'CSE', '3rd Year', 'https://github.com/'),
  (2, 'Priya Bisht', 'ECE', '2nd Year', 'https://www.linkedin.com/'),
  (3, 'Rohan Joshi', 'Mechanical', '4th Year', null)
), r(slug, type, title, unit, exam_type, exam_year, freq, label, solved, md, cidx) as (values
  ('c-programming','notes','Unit 1 — Basics, Data Types & Operators',1,null,null,null,null,null,
$md$## Structure of a C program
```c
#include <stdio.h>
int main(void) {
    printf("Hello, GBP!\n");
    return 0;
}
```
## Data types
| Type | Typical size | Format |
|---|---|---|
| `char` | 1 byte | `%c` |
| `int` | 4 bytes | `%d` |
| `float` | 4 bytes | `%f` |
| `double` | 8 bytes | `%lf` |

## Operators (high → low precedence)
1. `()` `[]` `->` `.`
2. Unary: `!` `~` `++` `--` `*` `&` `sizeof`
3. `*` `/` `%`, then `+` `-`
4. Relational, equality, then `&&`, `||`
5. Ternary `?:`, assignment, comma

**Remember:** `i++` uses the value then increments; `++i` increments first.$md$,1),
  ('c-programming','notes','Unit 3 — Arrays, Strings & Functions',3,null,null,null,null,null,
$md$## Arrays
- Contiguous memory, index starts at `0`.
- `int a[5] = {1,2,3};` → remaining elements are `0`.
- 2-D: `int m[3][4];` stored row-major.

## Strings
A string is a `char` array ending in `'\0'`.

| Function | Purpose |
|---|---|
| `strlen(s)` | length without `\0` |
| `strcpy(d,s)` | copy `s` into `d` |
| `strcmp(a,b)` | 0 if equal |
| `strcat(d,s)` | append |

## Functions
- **Call by value:** copies are passed, originals unchanged.
- **Call by reference:** pass addresses (`&x`) and use pointers.
- **Recursion** needs a base case, e.g. `fact(n) = n * fact(n-1)`, `fact(0) = 1`.$md$,1),
  ('c-programming','pyq','CT-1 Question Paper',null,'CT',2024,'🔥 Repeated 3x',null,null,
$md$**Time:** 1.5 hours · **Max marks:** 30

1. Explain the structure of a C program with a suitable example. *(5)*
2. Differentiate between `while` and `do-while` loops with flowcharts. *(5)*
3. Write a program to check whether a number is a palindrome. *(5)*
4. What is operator precedence and associativity? Evaluate `a = 5 + 3 * 2 / 4 % 3`. *(5)*
5. Write a program to print the Fibonacci series up to `n` terms. *(5)*
6. Explain `break` and `continue` with examples. *(5)*$md$,1),
  ('c-programming','pyq','End-Semester Question Paper',null,'Sem',2023,'High Weightage',null,null,
$md$**Time:** 3 hours · **Max marks:** 100

**Section A (short answers)**
1. Define a pointer. What is a dangling pointer?
2. Difference between `struct` and `union`.
3. What are storage classes in C?

**Section B (long answers)**
4. Write a program to multiply two matrices using functions.
5. Explain dynamic memory allocation: `malloc`, `calloc`, `realloc`, `free`.
6. Write a program to copy the contents of one file into another.
7. Explain call by value and call by reference with a swap program.$md$,2),
  ('c-programming','assignment','Assignment 1 — Control Statements',null,null,null,null,'Assignment 1',true,
$md$**Q1.** Largest of three numbers.
```c
if (a >= b && a >= c) max = a;
else if (b >= c) max = b;
else max = c;
```
**Q2.** Sum of digits of a number.
```c
while (n > 0) { sum += n % 10; n /= 10; }
```
**Q3.** Check prime: loop `i` from 2 to `sqrt(n)`; if `n % i == 0` it is not prime.

**Q4.** Print a right-angled star pattern using nested `for` loops (outer for rows, inner for stars).$md$,1),
  ('c-programming','assignment','Assignment 2 — Arrays & Pointers',null,null,null,null,'Assignment 2',true,
$md$**Q1.** Reverse an array in place: swap `a[i]` with `a[n-1-i]` for `i < n/2`.

**Q2.** Bubble sort.
```c
for (i = 0; i < n-1; i++)
  for (j = 0; j < n-1-i; j++)
    if (a[j] > a[j+1]) { t = a[j]; a[j] = a[j+1]; a[j+1] = t; }
```
**Q3.** Swap two numbers using pointers.
```c
void swap(int *x, int *y) { int t = *x; *x = *y; *y = t; }
```
**Q4.** Pointer arithmetic: `*(a + i)` is the same as `a[i]`.$md$,2),
  ('c-programming','cheatsheet','C Programming — Last-Night Cheatsheet',null,null,null,null,null,null,
$md$## Must-know
- `sizeof(int)` = 4, `sizeof(char)` = 1, `sizeof(double)` = 8 (typical)
- `scanf("%d", &x)` needs `&`; strings don't: `scanf("%s", s)`
- `=` assigns, `==` compares
- Array name = address of first element

## Format specifiers
`%d` int · `%f` float · `%lf` double · `%c` char · `%s` string · `%p` pointer

## Storage classes
| Class | Scope | Lifetime |
|---|---|---|
| `auto` | block | block |
| `static` | block/file | program |
| `extern` | global | program |
| `register` | block | block |

## Memory
`malloc(n)` uninitialised · `calloc(n, size)` zeroed · always `free()`

## File modes
`"r"` read · `"w"` write (truncate) · `"a"` append · `"r+"` read + write$md$,1),

  ('engineering-chemistry','notes','Unit 1 — Atomic & Molecular Structure',1,null,null,null,null,null,
$md$## Molecular Orbital Theory
- Atomic orbitals combine to form **bonding** and **antibonding** molecular orbitals.
- **Bond order** = (N_b − N_a) / 2
- Bond order > 0 → molecule is stable; higher bond order → shorter, stronger bond.

| Molecule | Bond order | Magnetic nature |
|---|---|---|
| H₂ | 1 | Diamagnetic |
| N₂ | 3 | Diamagnetic |
| O₂ | 2 | Paramagnetic |
| He₂ | 0 | Does not exist |

## Filling order (up to N₂)
σ1s, σ*1s, σ2s, σ*2s, π2p, σ2p, π*2p, σ*2p

For O₂ and F₂, σ2p comes **before** π2p.$md$,2),
  ('engineering-chemistry','notes','Unit 2 — Water Technology',2,null,null,null,null,null,
$md$## Hardness of water
- **Temporary:** bicarbonates of Ca and Mg — removed by boiling.
- **Permanent:** chlorides and sulphates of Ca and Mg.
- Expressed in **ppm of CaCO₃ equivalents**.

**CaCO₃ equivalent** = (mass of salt × 100) / (2 × equivalent mass of salt)

## Softening methods
1. Lime–soda process
2. Zeolite (permutit) process
3. Ion-exchange (demineralisation)

## EDTA method
EDTA forms a stable complex with Ca²⁺ / Mg²⁺ at pH ≈ 10 using Eriochrome Black-T (wine red → blue).$md$,2),
  ('engineering-chemistry','pyq','CT-1 Question Paper',null,'CT',2024,'High Weightage',null,null,
$md$**Time:** 1.5 hours · **Max marks:** 30

1. Draw the molecular orbital diagram of O₂ and explain its paramagnetism. *(6)*
2. Calculate the bond order of N₂, N₂⁺ and O₂⁻. *(6)*
3. Differentiate between temporary and permanent hardness. *(6)*
4. Describe the EDTA method for determining hardness. *(6)*
5. A water sample contains 16.2 mg/L Ca(HCO₃)₂ and 9.5 mg/L MgCl₂. Calculate total hardness. *(6)*$md$,2),
  ('engineering-chemistry','pyq','End-Semester Question Paper',null,'Sem',2023,'🔥 Repeated 3x',null,null,
$md$**Time:** 3 hours · **Max marks:** 100

1. Explain the zeolite process of water softening with a neat diagram.
2. What is corrosion? Explain the electrochemical theory of rusting.
3. Define calorific value. Describe the bomb calorimeter.
4. Distinguish between addition and condensation polymerisation with examples.
5. Explain the Nernst equation and its applications.
6. Write notes on: (a) Biodegradable polymers (b) Cathodic protection.$md$,3),
  ('engineering-chemistry','assignment','Assignment 1 — Bonding & MOT',null,null,null,null,'Assignment 1',true,
$md$**Q1.** Bond order of O₂⁺: N_b = 10, N_a = 5 → (10 − 5)/2 = **2.5**.

**Q2.** Why is He₂ not formed? N_b = 2, N_a = 2 → bond order **0**.

**Q3.** Arrange by stability: O₂⁺ (2.5) > O₂ (2) > O₂⁻ (1.5) > O₂²⁻ (1).

**Q4.** N₂ is diamagnetic because all electrons are paired; O₂ has two unpaired electrons in π*2p, so it is paramagnetic.$md$,2),
  ('engineering-chemistry','assignment','Assignment 2 — Water Hardness Numericals',null,null,null,null,'Assignment 2',true,
$md$**Q1.** 100 mL of water needs 12 mL of 0.01 M EDTA.
Hardness = (12 × 0.01 × 100 × 1000) / 100 = **120 ppm**.

**Q2.** Convert 14.6 mg/L Mg(HCO₃)₂ to CaCO₃ equivalents:
14.6 × 100 / 146 = **10 ppm**.

**Q3.** Lime required removes temporary hardness, Mg salts, CO₂ and free acids; soda removes permanent Ca hardness.

**Q4.** Zeolite is regenerated using 10% NaCl (brine) solution.$md$,3),
  ('engineering-chemistry','cheatsheet','Engineering Chemistry — Formula Sheet',null,null,null,null,null,null,
$md$## Formulas
- Bond order = (N_b − N_a) / 2
- Hardness (ppm) = mass of salt × 100 / molar mass-based equivalent
- Nernst: E = E° − (0.0591 / n) log Q at 25 °C
- HCV (Dulong) = (1/100) [8080 C + 34500 (H − O/8) + 2240 S] kcal/kg
- LCV = HCV − 0.09 H × 587

## Quick facts
- 1 ppm = 1 mg/L = 0.1 °Fr = 0.07 °Cl
- EBT indicator: wine red → blue at pH 10
- Rust: Fe₂O₃·xH₂O
- Nylon-6,6: hexamethylenediamine + adipic acid
- Bakelite: phenol + formaldehyde$md$,2),

  ('engineering-physics','notes','Unit 1 — Wave Optics: Interference',1,null,null,null,null,null,
$md$## Conditions for sustained interference
- Sources must be **coherent** and monochromatic.
- Amplitudes should be nearly equal.

## Young's double slit
- Fringe width: **β = λD / d**
- Bright fringe: path difference = nλ
- Dark fringe: path difference = (2n + 1) λ / 2

## Newton's rings
- Diameter of nth dark ring: **D_n² = 4nλR**
- λ = (D²ₙ₊ₚ − D²ₙ) / (4pR)
- Centre is dark in reflected light.

## Thin films
2μt cos r = nλ (dark, reflected) · 2μt cos r = (2n + 1) λ/2 (bright, reflected)$md$,3),
  ('engineering-physics','notes','Unit 4 — Quantum Mechanics',4,null,null,null,null,null,
$md$## de Broglie hypothesis
λ = h / p = h / √(2mE) = h / √(2meV)

## Heisenberg uncertainty principle
Δx · Δp ≥ ħ / 2

## Schrödinger equation (time-independent)
d²ψ/dx² + (2m/ħ²)(E − V)ψ = 0

## Particle in a 1-D box (length L)
- Energy: **Eₙ = n²h² / 8mL²**
- Wave function: ψₙ = √(2/L) sin(nπx / L)
- Energy levels are discrete; lowest energy is not zero.$md$,3),
  ('engineering-physics','pyq','CT-2 Question Paper',null,'CT',2025,'🔥 Repeated 3x',null,null,
$md$**Time:** 1.5 hours · **Max marks:** 30

1. Derive the expression for fringe width in Young's double slit experiment. *(6)*
2. Explain the formation of Newton's rings and derive the diameter of the nth dark ring. *(6)*
3. In Newton's rings, the diameter of the 5th and 15th dark rings are 0.336 cm and 0.590 cm. If R = 100 cm, find λ. *(6)*
4. Distinguish between Fresnel and Fraunhofer diffraction. *(6)*
5. What is the resolving power of a grating? *(6)*$md$,3),
  ('engineering-physics','pyq','End-Semester Question Paper',null,'Sem',2024,'High Weightage',null,null,
$md$**Time:** 3 hours · **Max marks:** 100

1. State and explain Heisenberg's uncertainty principle. Show that an electron cannot exist inside the nucleus.
2. Derive the time-independent Schrödinger wave equation.
3. Solve the Schrödinger equation for a particle in a one-dimensional box.
4. Explain the construction and working of a He–Ne laser.
5. Derive the expression for numerical aperture of an optical fibre.
6. Write Maxwell's equations in differential form and explain their physical significance.$md$,1),
  ('engineering-physics','assignment','Assignment 1 — Interference Numericals',null,null,null,null,'Assignment 1',true,
$md$**Q1.** λ = 589 nm, D = 1 m, d = 0.5 mm.
β = λD/d = (589 × 10⁻⁹ × 1) / (0.5 × 10⁻³) = **1.178 mm**.

**Q2.** Newton's rings: D₅ = 0.336 cm, D₁₅ = 0.590 cm, R = 100 cm.
λ = (0.590² − 0.336²) / (4 × 10 × 100) = **5.88 × 10⁻⁵ cm**.

**Q3.** A soap film (μ = 1.33) appears dark for λ = 600 nm at normal incidence.
Minimum t = λ / 2μ = **225.6 nm**.$md$,3),
  ('engineering-physics','assignment','Assignment 2 — Quantum Mechanics',null,null,null,null,'Assignment 2',true,
$md$**Q1.** de Broglie wavelength of an electron accelerated through 100 V:
λ = 12.27 / √V Å = **1.227 Å**.

**Q2.** Electron in a box of L = 1 Å, ground state energy:
E₁ = h² / 8mL² ≈ **37.6 eV**.

**Q3.** If Δx = 1 Å for an electron, Δp ≥ ħ / 2Δx ≈ **5.3 × 10⁻²⁵ kg·m/s**.

**Q4.** ψ must be finite, single-valued and continuous, and normalised: ∫|ψ|² dx = 1.$md$,1),
  ('engineering-physics','cheatsheet','Engineering Physics — Formula Sheet',null,null,null,null,null,null,
$md$## Optics
- β = λD / d
- Newton's rings: D_n² = 4nλR
- Grating: (a + b) sin θ = nλ
- Resolving power of grating = nN
- Malus' law: I = I₀ cos²θ

## Quantum
- λ = h / p = 12.27 / √V Å (electron)
- Δx Δp ≥ ħ / 2
- Eₙ = n²h² / 8mL²

## Lasers & fibres
- NA = √(n₁² − n₂²)
- Acceptance angle θ₀ = sin⁻¹(NA)
- V-number = (2πa / λ) × NA

## Constants
h = 6.626 × 10⁻³⁴ J·s · c = 3 × 10⁸ m/s · e = 1.6 × 10⁻¹⁹ C · mₑ = 9.1 × 10⁻³¹ kg$md$,3),

  ('vector-calculus','notes','Unit 1 — Gradient, Divergence & Curl',1,null,null,null,null,null,
$md$## Del operator
∇ = î ∂/∂x + ĵ ∂/∂y + k̂ ∂/∂z

## Gradient (scalar → vector)
∇φ points in the direction of maximum increase of φ.
**Directional derivative** along â = ∇φ · â

## Divergence (vector → scalar)
∇ · F = ∂F₁/∂x + ∂F₂/∂y + ∂F₃/∂z
If ∇ · F = 0 the field is **solenoidal**.

## Curl (vector → vector)
∇ × F = determinant of (î, ĵ, k̂; ∂/∂x, ∂/∂y, ∂/∂z; F₁, F₂, F₃)
If ∇ × F = 0 the field is **irrotational** (conservative).

## Identities
- curl (grad φ) = 0
- div (curl F) = 0$md$,1),
  ('vector-calculus','notes','Unit 2 — Line, Surface & Volume Integrals',2,null,null,null,null,null,
$md$## Line integral
∫_C F · dr — work done by F along curve C. Path-independent if F is conservative.

## Green's theorem (plane)
∮_C (M dx + N dy) = ∬_R (∂N/∂x − ∂M/∂y) dx dy

## Stokes' theorem
∮_C F · dr = ∬_S (∇ × F) · n̂ dS

## Gauss divergence theorem
∯_S F · n̂ dS = ∭_V (∇ · F) dV

**Tip:** for a closed surface, always try Gauss first — the volume integral is usually easier.$md$,1),
  ('vector-calculus','pyq','CT-1 Question Paper',null,'CT',2025,'High Weightage',null,null,
$md$**Time:** 1.5 hours · **Max marks:** 30

1. Find the directional derivative of φ = x²yz + 4xz² at (1, −2, −1) in the direction 2î − ĵ − 2k̂. *(6)*
2. Show that F = (y² + 2xz²)î + (2xy − z)ĵ + (2x²z − y + 2z)k̂ is irrotational and find its scalar potential. *(6)*
3. Find div F and curl F for F = xyz î + 3x²y ĵ + (xz² − y²z) k̂. *(6)*
4. Prove that curl (grad φ) = 0. *(6)*
5. Find the unit normal to the surface x² + y² − z = 1 at (1, 1, 1). *(6)*$md$,1),
  ('vector-calculus','pyq','End-Semester Question Paper',null,'Sem',2024,'🔥 Repeated 3x',null,null,
$md$**Time:** 3 hours · **Max marks:** 100

1. Verify Green's theorem for ∮ (xy + y²) dx + x² dy, where C is bounded by y = x and y = x².
2. Verify Stokes' theorem for F = (x² + y²)î − 2xy ĵ over the rectangle x = ±a, y = 0, y = b.
3. Verify the Gauss divergence theorem for F = 4xz î − y² ĵ + yz k̂ over the unit cube.
4. Evaluate ∫ F · dr for F = 3xy î − y² ĵ along y = 2x² from (0,0) to (1,2).
5. Find the work done in moving a particle in the force field F = 3x² î + (2xz − y) ĵ + z k̂ along the straight line from (0,0,0) to (2,1,3).$md$,2),
  ('vector-calculus','assignment','Assignment 1 — Vector Differentiation',null,null,null,null,'Assignment 1',true,
$md$**Q1.** φ = x²y + yz. ∇φ = 2xy î + (x² + z) ĵ + y k̂. At (1, 2, 3): **4î + 4ĵ + 2k̂**.

**Q2.** F = x² î + y² ĵ + z² k̂. div F = 2x + 2y + 2z; curl F = **0** (irrotational).

**Q3.** Value of a so that F = (x + 3y)î + (y − 2z)ĵ + (x + az)k̂ is solenoidal:
1 + 1 + a = 0 → **a = −2**.

**Q4.** For r = xî + yĵ + zk̂: div r = 3, curl r = 0.$md$,1),
  ('vector-calculus','assignment','Assignment 2 — Integral Theorems',null,null,null,null,'Assignment 2',true,
$md$**Q1.** Using Green's theorem, ∮ (x² dx + xy dy) over the unit square = ∬ y dx dy = **1/2**.

**Q2.** Flux of F = xî + yĵ + zk̂ through a sphere of radius a:
∭ 3 dV = 3 × (4/3)πa³ = **4πa³**.

**Q3.** For a conservative field, ∮ F · dr over any closed curve = **0**.

**Q4.** Work done by F = yî + xĵ from (0,0) to (1,1): potential φ = xy → φ(1,1) − φ(0,0) = **1**.$md$,2),
  ('vector-calculus','cheatsheet','Vector Calculus — One-Page Revision',null,null,null,null,null,null,
$md$## Operators
- grad φ = ∇φ (vector) · div F = ∇ · F (scalar) · curl F = ∇ × F (vector)
- Solenoidal: div F = 0 · Irrotational: curl F = 0

## Identities
- curl grad φ = 0
- div curl F = 0
- div (φF) = φ div F + F · grad φ
- ∇²φ = div grad φ

## Theorems
| Theorem | Converts |
|---|---|
| Green | line ↔ double integral (plane) |
| Stokes | line ↔ surface integral |
| Gauss | surface ↔ volume integral |

## Position vector
div r = 3 · curl r = 0 · ∇(rⁿ) = n rⁿ⁻² r · ∇²(1/r) = 0$md$,1),

  ('intro-machine-learning','notes','Unit 1 — Types of Learning & Regression',1,null,null,null,null,null,
$md$## Types of learning
- **Supervised:** labelled data (regression, classification)
- **Unsupervised:** no labels (clustering, dimensionality reduction)
- **Reinforcement:** agent learns from rewards

## Linear regression
Hypothesis: h(x) = θ₀ + θ₁x
Cost: J(θ) = (1/2m) Σ (h(xᵢ) − yᵢ)²
Gradient descent: θⱼ := θⱼ − α ∂J/∂θⱼ

## Bias–variance
- High bias → underfitting · High variance → overfitting
- Fix overfitting with more data, regularisation (L1/L2) or simpler models.$md$,1),
  ('intro-machine-learning','pyq','CT-1 Question Paper',null,'CT',2025,'🔥 Repeated 3x',null,null,
$md$1. Differentiate between supervised, unsupervised and reinforcement learning. *(6)*
2. Derive the gradient descent update rule for linear regression. *(6)*
3. Explain overfitting and underfitting with diagrams. *(6)*
4. What is a confusion matrix? Define precision, recall and F1-score. *(6)*
5. Explain k-fold cross-validation. *(6)*$md$,1),
  ('intro-machine-learning','pyq','End-Semester Question Paper',null,'Sem',2024,'High Weightage',null,null,
$md$1. Explain the k-Nearest Neighbour algorithm with an example.
2. Build a decision tree using information gain (ID3) for a given dataset.
3. Explain the working of Support Vector Machines and the kernel trick.
4. Describe the k-means clustering algorithm and its limitations.
5. Explain Naive Bayes classification with a worked example.
6. Write notes on: (a) PCA (b) Regularisation.$md$,1),
  ('intro-machine-learning','assignment','Assignment 1 — Regression Basics',null,null,null,null,'Assignment 1',true,
$md$**Q1.** Points (1,2), (2,4), (3,6): least-squares line is **y = 2x**.

**Q2.** With α too large gradient descent diverges; too small it converges slowly.

**Q3.** MSE for predictions (2.5, 4, 5.5) against (2, 4, 6) = (0.25 + 0 + 0.25)/3 = **0.167**.$md$,1),
  ('intro-machine-learning','assignment','Assignment 2 — Classification Metrics',null,null,null,null,'Assignment 2',true,
$md$**Q1.** TP = 40, FP = 10, FN = 20, TN = 30.
Precision = 40/50 = **0.80** · Recall = 40/60 = **0.67** · Accuracy = 70/100 = **0.70**.

**Q2.** F1 = 2PR / (P + R) = **0.73**.

**Q3.** Use recall when missing a positive is costly (e.g. disease screening).$md$,2),
  ('intro-machine-learning','cheatsheet','Machine Learning — Quick Revision',null,null,null,null,null,null,
$md$## Metrics
- Precision = TP / (TP + FP) · Recall = TP / (TP + FN)
- F1 = 2PR / (P + R) · Accuracy = (TP + TN) / total

## Algorithms at a glance
| Algorithm | Type | Key idea |
|---|---|---|
| Linear regression | Supervised | fit a line, minimise MSE |
| Logistic regression | Supervised | sigmoid → probability |
| k-NN | Supervised | majority vote of neighbours |
| Decision tree | Supervised | split on information gain |
| k-means | Unsupervised | assign to nearest centroid |

## Entropy
H = −Σ pᵢ log₂ pᵢ · Gain = H(parent) − Σ weighted H(children)$md$,1),

  ('manufacturing-processes','notes','Unit 1 — Casting Processes',1,null,null,null,null,null,
$md$## Sand casting steps
1. Pattern making
2. Mould and core making
3. Melting and pouring
4. Solidification and cooling
5. Shake-out, fettling and inspection

## Pattern allowances
Shrinkage · Machining · Draft (taper) · Distortion · Rapping (shake)

## Gating system
Pouring basin → sprue → runner → ingate → riser

## Common casting defects
| Defect | Cause |
|---|---|
| Blow holes | excess moisture, low permeability |
| Shrinkage cavity | inadequate riser |
| Cold shut | low pouring temperature |
| Misrun | metal solidifies before filling |$md$,3),
  ('manufacturing-processes','pyq','CT-1 Question Paper',null,'CT',2024,'High Weightage',null,null,
$md$1. Explain the steps involved in sand casting with a neat sketch. *(6)*
2. What are pattern allowances? Explain any four. *(6)*
3. Describe the elements of a gating system. *(6)*
4. List casting defects with their causes and remedies. *(6)*
5. Differentiate between hot working and cold working. *(6)*$md$,3),
  ('manufacturing-processes','pyq','End-Semester Question Paper',null,'Sem',2023,'🔥 Repeated 3x',null,null,
$md$1. Explain the investment casting process and its applications.
2. Describe the principle of arc welding. Compare MIG and TIG welding.
3. Explain rolling, forging and extrusion with sketches.
4. What is powder metallurgy? List its steps and advantages.
5. Explain the geometry of a single-point cutting tool.
6. Write notes on: (a) Die casting (b) Soldering and brazing.$md$,3),
  ('manufacturing-processes','assignment','Assignment 1 — Casting',null,null,null,null,'Assignment 1',true,
$md$**Q1.** Shrinkage allowance for cast iron ≈ 10 mm/m; for steel ≈ 20 mm/m.

**Q2.** Chvorinov's rule: solidification time t = k (V/A)². A riser must have a larger V/A than the casting.

**Q3.** A cube of side 10 cm: V/A = 1000/600 = 1.67 cm → t ∝ **2.78 k**.

**Q4.** Green sand = silica sand + clay (binder) + water.$md$,3),
  ('manufacturing-processes','assignment','Assignment 2 — Welding & Forming',null,null,null,null,'Assignment 2',true,
$md$**Q1.** Heat input in arc welding H = (V × I × 60) / travel speed. For 25 V, 200 A, 300 mm/min → **1000 J/mm**.

**Q2.** TIG uses a non-consumable tungsten electrode; MIG uses a consumable wire.

**Q3.** Hot working is done above the recrystallisation temperature; cold working below it, giving better finish and strength.$md$,3),
  ('manufacturing-processes','cheatsheet','Manufacturing Processes — Quick Sheet',null,null,null,null,null,null,
$md$## Formulas
- Chvorinov: t = k (V/A)²
- Welding heat input: H = VI / v
- Forging reduction ratio = A₀ / A_f
- Rolling draft: Δh = h₀ − h_f, max draft = μ²R

## Remember
- Recrystallisation temp ≈ 0.4 × melting temp (K)
- Flux protects the weld pool from oxidation
- Draft allowance helps pattern removal
- Powder metallurgy: mixing → compacting → sintering$md$,3),

  ('biochemistry','notes','Unit 1 — Biomolecules: Carbohydrates & Proteins',1,null,null,null,null,null,
$md$## Carbohydrates
- **Monosaccharides:** glucose, fructose, galactose
- **Disaccharides:** sucrose (glucose + fructose), lactose (glucose + galactose), maltose (glucose + glucose)
- **Polysaccharides:** starch, glycogen (storage), cellulose (structural)
- Glycosidic bond links sugar units.

## Proteins
- Built from 20 amino acids joined by **peptide bonds**.

| Level | Stabilised by |
|---|---|
| Primary | peptide bonds |
| Secondary (α-helix, β-sheet) | hydrogen bonds |
| Tertiary | disulphide, ionic, hydrophobic interactions |
| Quaternary | interactions between subunits |

**Denaturation** destroys secondary and higher structure, not the primary structure.$md$,2),
  ('biochemistry','pyq','CT-1 Question Paper',null,'CT',2025,'High Weightage',null,null,
$md$1. Classify carbohydrates with suitable examples. *(6)*
2. Explain the four levels of protein structure. *(6)*
3. What are essential amino acids? List them. *(6)*
4. Differentiate between reducing and non-reducing sugars. *(6)*
5. Describe the structure of the peptide bond. *(6)*$md$,2),
  ('biochemistry','pyq','End-Semester Question Paper',null,'Sem',2024,'🔥 Repeated 3x',null,null,
$md$1. Describe glycolysis with all steps and its energetics.
2. Explain the Krebs (TCA) cycle and its significance.
3. Derive the Michaelis–Menten equation.
4. Explain competitive and non-competitive enzyme inhibition with Lineweaver–Burk plots.
5. Describe the Watson–Crick model of DNA.
6. Write notes on: (a) β-oxidation of fatty acids (b) Electron transport chain.$md$,2),
  ('biochemistry','assignment','Assignment 1 — Biomolecules',null,null,null,null,'Assignment 1',true,
$md$**Q1.** Sucrose is non-reducing because both anomeric carbons are involved in the glycosidic bond.

**Q2.** Starch has α-1,4 (and α-1,6) linkages; cellulose has β-1,4 linkages, which humans cannot digest.

**Q3.** At its isoelectric point (pI) an amino acid has zero net charge and exists as a zwitterion.$md$,2),
  ('biochemistry','assignment','Assignment 2 — Enzyme Kinetics',null,null,null,null,'Assignment 2',true,
$md$**Q1.** v = Vmax [S] / (Km + [S]). When [S] = Km, v = **Vmax / 2**.

**Q2.** Vmax = 100 µmol/min, Km = 2 mM, [S] = 6 mM → v = 100 × 6 / 8 = **75 µmol/min**.

**Q3.** Competitive inhibition: Km increases, Vmax unchanged. Non-competitive: Vmax decreases, Km unchanged.$md$,2),
  ('biochemistry','cheatsheet','Biochemistry — Last-Night Sheet',null,null,null,null,null,null,
$md$## Energy yields
- Glycolysis: net **2 ATP + 2 NADH** per glucose
- TCA cycle (per acetyl-CoA): 3 NADH, 1 FADH₂, 1 GTP
- Complete oxidation of glucose ≈ **30–32 ATP**

## Enzymes
- v = Vmax [S] / (Km + [S])
- Lineweaver–Burk: 1/v = (Km/Vmax)(1/[S]) + 1/Vmax
- Low Km = high affinity

## DNA
- A=T (2 H-bonds), G≡C (3 H-bonds)
- Chargaff: A + G = T + C
- B-DNA: 10 bp per turn, 3.4 nm pitch$md$,2)
)
insert into public.resources (subject_id, type, title, unit, exam_type, exam_year, frequency_tag, assignment_label, solved, content_md, composer_name, composer_branch, composer_year, composer_social, status)
select s.id, r.type::public.resource_type, r.title, r.unit::int, r.exam_type, r.exam_year::int, r.freq, r.label, r.solved::boolean, r.md, c.name, c.branch, c.yr, c.social, 'approved'
from r join public.subjects s on s.slug = r.slug join c on c.idx = r.cidx;