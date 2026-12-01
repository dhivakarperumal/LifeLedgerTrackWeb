# Life Ledger: Website and Database Analysis

Schema metadata was read from the configured MySQL database using read-only
`information_schema` queries on 1 December 2026. No record values, credentials,
or attachment contents were read. Example values in this document are synthetic.
The application also creates and migrates tables at backend startup; the live
schema below is authoritative where it differs from the initial declarations in
`Backend/src/config/db.js`.

## Application map

The active client router is a hash router in `Frontend/src/main.jsx`. Public
screens are Login and Register. All `/admin/*` screens are behind
`PrivateRoute` with `allowedRoles=["admin"]`, plus app-lock verification.

| Route | Screen/module |
|---|---|
| `/admin` | Dashboard |
| `/admin/expensive/all` | Expenses and expense details |
| `/admin/expensive/category` | Categories |
| `/admin/products/category` | Category screen alias |
| `/admin/more/income` | Income and income details |
| `/admin/more/transfer` | Transfers, transfer history, details |
| `/admin/planner/calendar` | Calendar events and reminders |
| `/admin/planner/reminders` | Calendar/reminder screen alias |
| `/admin/planner/todos` | To-do tasks |
| `/admin/users/diary` | Diary entries and attachments |
| `/admin/users/memories` | Memories and media |
| `/admin/users/all`, `/admin/users/new` | Customer/account management |
| `/admin/reports` | Reports/export |
| `/admin/profile` | Current profile |
| `/admin/settings` | App-lock/security settings |

`Frontend/src/App.jsx` is not mounted by the active router in `main.jsx`. The
sidebar currently hides Customers for accounts other than a hard-coded email,
even though the route itself is authorized by the admin role.

## Authentication and ownership

- JWT authentication resolves the token to `users.id`; `req.user` includes
  `id`, `user_id`, and `role`.
- Admin pages require the `admin` role. Most data APIs additionally scope records
  to the signed-in `user_id`; user-management APIs have explicit admin checks.
- App-lock middleware protects private API actions after authentication.
- Media endpoints require authentication and app unlock; private media paths
  are checked against `media_files`.
- Customer/account import must be admin-only, restrict new accounts to the
  `Customer` role, require an initial password, hash it, and never export
  passwords or app-lock credentials.
- Import/restore must use the authenticated owner, never a `user_id` supplied
  in an uploaded file.

## API inventory

All APIs are mounted by `Backend/index.js` under `/api`.

| Prefix | Existing operations and response conventions |
|---|---|
| `/auth` | Login/register, admin user list/edit/status/delete, profile, password change. Registration returns `{message,user_id}`; list returns rows. |
| `/app-lock` | Settings, unlock/lock/logout, WebAuthn challenge/verification. |
| `/categories` | List returns category rows; create returns `{message,id,catId}`; update/delete by category `catId`. |
| `/incomes` | List returns rows; create returns `{message,income}`; update/delete; monthly budget. |
| `/transfers` | List returns transfer rows; create returns `{message,transfer}`; update/delete, history, fund-from-income, return-to-income. |
| `/expenses` | List/statistics/detail; create/update/delete. Create returns `{message,expense}`. |
| `/todos` | List returns `{success,data}`; create/update return `{success,data,message}`. |
| `/calendar` | Events/reminders CRUD, completion/snooze, summary. Most responses use `{success,data}`. |
| `/memories` | Memories/categories CRUD, favorite, media upload; lists may be paginated. |
| `/diary` | Entries/categories CRUD, favorite, attachment upload/delete. |
| `/media` | Upload/list/stream/details/read/delete. |
| `/dashboard` | User-scoped dashboard aggregates. |

The backend create APIs are the canonical validation/business-rule layer. Income,
transfer, and expense creation can change calculated balances; imports must not
insert those records by bypassing their domain logic.

## Live database structure

`!` means `NOT NULL`; `?` means nullable. Defaults are shown after `=`.
`PK`, `UNI`, and `MUL` are MySQL key metadata. `AUTO` is auto-increment.

| Table | Columns (type, nullability, default, keys) |
|---|---|
| `users` | `id INT! PK AUTO`; `user_id VARCHAR(50)? UNI`; `username VARCHAR(100)? UNI`; `name VARCHAR(100)?`; `email VARCHAR(255)? UNI`; `phone VARCHAR(50)?`; `role VARCHAR(50)? = Customer`; `status VARCHAR(20)? = Active`; `password VARCHAR(255)?`; `street_address TEXT?`; `city VARCHAR(100)?`; `district VARCHAR(100)?`; `state VARCHAR(100)?`; `country VARCHAR(100)? = India`; `zip_code VARCHAR(50)?`; `monthly_budget DECIMAL(12,2)! = 0`; `created_at TIMESTAMP! = CURRENT_TIMESTAMP`; `created_by VARCHAR(50)?`; `updated_by VARCHAR(50)?`; `updated_at TIMESTAMP? = CURRENT_TIMESTAMP ON UPDATE`. |
| `categories` | `id INT! PK AUTO`; `user_id VARCHAR(50)?`; `catId VARCHAR(50)?`; `name VARCHAR(120)?`; `description TEXT?`; `status VARCHAR(20)? = Active`; `catType VARCHAR(50)? = Expensive`; `subcategory JSON/longtext?`; `images JSON/longtext?`; `created_at TIMESTAMP! = CURRENT_TIMESTAMP`; `created_by VARCHAR(50)?`; `updated_by VARCHAR(50)?`; `updated_at TIMESTAMP? = CURRENT_TIMESTAMP ON UPDATE`. |
| `income` | `id INT! PK AUTO`; `user_id VARCHAR(50)?`; `title VARCHAR(255)!`; `amount DECIMAL(12,2)!`; `remaining_amount DECIMAL(12,2)! = 0`; `monthly_budget DECIMAL(12,2)! = 0`; `category VARCHAR(100)!`; `income_date DATE!`; `payment_method VARCHAR(100)?`; `notes TEXT?`; `recurring ENUM(Yes,No)! = No`; `attachment TEXT?`; `created_at TIMESTAMP! = CURRENT_TIMESTAMP`; `created_by VARCHAR(50)?`; `updated_by VARCHAR(50)?`; `updated_at TIMESTAMP? = CURRENT_TIMESTAMP ON UPDATE`. |
| `transfers` | `id INT! PK AUTO`; `user_id VARCHAR(50)?`; `title VARCHAR(255)!`; `amount DECIMAL(12,2)!`; `remaining_amount DECIMAL(12,2)?`; `source_income_id INT?`; `category VARCHAR(100)!`; `transfer_from VARCHAR(100)!`; `transfer_to VARCHAR(100)!`; `transfer_date DATE!`; `payment_method VARCHAR(100)?`; `notes TEXT?`; `receipt VARCHAR(500)?`; `created_by VARCHAR(50)?`; `updated_by VARCHAR(50)?`; `created_at TIMESTAMP! = CURRENT_TIMESTAMP`; `updated_at TIMESTAMP! = CURRENT_TIMESTAMP ON UPDATE`; `parent_transfer_id INT?`. |
| `expenses` | `id INT! PK AUTO`; `user_id VARCHAR(50)?`; `title VARCHAR(255)!`; `expense_amount DECIMAL(12,2)!`; `transfer_amount DECIMAL(12,2)?`; `transfer_id INT?`; `remaining_amount DECIMAL(12,2)?`; `category VARCHAR(100)!`; `payment_method VARCHAR(100)? = Cash`; `expense_date DATE!`; `expense_time TIME?`; `notes TEXT?`; `recurring ENUM(Yes,No)! = No`; `attachment TEXT?`; `created_by VARCHAR(50)?`; `updated_by VARCHAR(50)?`; `created_at TIMESTAMP! = CURRENT_TIMESTAMP`; `updated_at TIMESTAMP! = CURRENT_TIMESTAMP ON UPDATE`; `from VARCHAR(255)?`; `to VARCHAR(255)?`; `location VARCHAR(255)?`; `travel_time TIME?`. |
| `todo_tasks` | `id INT! PK AUTO`; `user_id VARCHAR(50)!`; `title VARCHAR(255)!`; `description TEXT?`; `status ENUM(Pending,In Progress,Completed)! = Pending`; `priority ENUM(High,Medium,Low)! = Medium`; `due_date DATE?`; `reminder_at DATETIME?`; `created_at TIMESTAMP! = CURRENT_TIMESTAMP`; `updated_at TIMESTAMP! = CURRENT_TIMESTAMP ON UPDATE`; `amount DECIMAL(12,2)?`. |
| `calendar_events` | `id VARCHAR(64)! PK`; `user_id VARCHAR(50)?`; `title VARCHAR(255)!`; `category VARCHAR(100)!`; `start_date DATE!`; `start_time TIME?`; `end_date DATE?`; `end_time TIME?`; `all_day BOOLEAN? = false`; `location VARCHAR(255)?`; `description TEXT?`; `priority VARCHAR(20)? = Medium`; `color VARCHAR(30)? = #7C3AED`; `reminder VARCHAR(80)? = 15 minutes before`; `repeat_option VARCHAR(20)? = None`; `attachment VARCHAR(500)?`; `status VARCHAR(30)? = Upcoming`; `created_by VARCHAR(50)?`; `updated_by VARCHAR(50)?`; `created_at TIMESTAMP! = CURRENT_TIMESTAMP`; `updated_at TIMESTAMP! = CURRENT_TIMESTAMP ON UPDATE`. |
| `calendar_reminders` | `id VARCHAR(64)! PK`; `user_id VARCHAR(50)?`; `title VARCHAR(255)!`; `category VARCHAR(100)!`; `reminder_date DATE!`; `reminder_time TIME?`; `priority VARCHAR(20)? = Medium`; `notes TEXT?`; `related_event VARCHAR(64)?`; `notification_enabled BOOLEAN? = true`; `repeat_option VARCHAR(20)? = None`; `status VARCHAR(30)? = Pending`; `completed_at TIMESTAMP?`; `snoozed_at TIMESTAMP?`; `created_by VARCHAR(50)?`; `updated_by VARCHAR(50)?`; `created_at TIMESTAMP! = CURRENT_TIMESTAMP`; `updated_at TIMESTAMP! = CURRENT_TIMESTAMP ON UPDATE`. |
| `memories` | `id INT! PK AUTO`; `user_id VARCHAR(50)!`; `title VARCHAR(255)!`; `description TEXT?`; `category_id INT?`; `category_name VARCHAR(120)?`; `category_color VARCHAR(30)? = #8B5CF6`; `memory_date DATE!`; `location VARCHAR(255)?`; `mood VARCHAR(80)? = Happy`; `tags JSON/longtext?`; `status ENUM(published,draft)? = published`; `is_favorite BOOLEAN? = false`; `media_url VARCHAR(500)?`; `media_gallery JSON/longtext?`; `media_type VARCHAR(50)? = image`; `voice_note TEXT?`; `created_by VARCHAR(50)?`; `updated_by VARCHAR(50)?`; `created_at TIMESTAMP! = CURRENT_TIMESTAMP`; `updated_at TIMESTAMP! = CURRENT_TIMESTAMP ON UPDATE`; `category VARCHAR(100)?`. |
| `diary_entries` | `id INT! PK AUTO`; `user_id VARCHAR(50)!`; `title VARCHAR(255)!`; `content LONGTEXT!`; `category_id INT?`; `category_name VARCHAR(120)?`; `mood VARCHAR(50)? = Normal`; `tags JSON/longtext?`; `location VARCHAR(255)?`; `entry_date DATE!`; `entry_time TIME?`; `status ENUM(published,draft)? = published`; `is_favorite BOOLEAN? = false`; `is_private BOOLEAN? = false`; `is_locked BOOLEAN? = false`; `image_path VARCHAR(500)?`; `video_path VARCHAR(500)?`; `audio_path VARCHAR(500)?`; `file_path VARCHAR(500)?`; `media_files JSON/longtext?`; `created_by VARCHAR(50)?`; `updated_by VARCHAR(50)?`; `created_at TIMESTAMP! = CURRENT_TIMESTAMP`; `updated_at TIMESTAMP! = CURRENT_TIMESTAMP ON UPDATE`; `category VARCHAR(100)?`. |
| `media_files` | `id INT! PK AUTO`; `user_id VARCHAR(50)!`; `memory_id INT?`; `diary_id INT?`; `file_name VARCHAR(255)!`; `original_name VARCHAR(255)!`; `stored_name VARCHAR(255)!`; `file_path VARCHAR(500)!`; `file_url VARCHAR(500)!`; `file_type VARCHAR(50)!`; `media_type VARCHAR(20)!`; `mime_type VARCHAR(100)!`; `file_size BIGINT!`; `created_at TIMESTAMP! = CURRENT_TIMESTAMP`; `updated_at TIMESTAMP! = CURRENT_TIMESTAMP ON UPDATE`. |
| `transfer_allocations` | `id INT! PK AUTO`; `user_id VARCHAR(50)!`; `transfer_id INT!`; `previous_amount DECIMAL(12,2)!`; `amount DECIMAL(12,2)!`; `remaining_amount DECIMAL(12,2)!`; `purpose VARCHAR(120)!`; `reason TEXT?`; `transfer_date DATE!`; `created_by VARCHAR(50)?`; `updated_by VARCHAR(50)?`; `created_at TIMESTAMP! = CURRENT_TIMESTAMP`; `updated_at TIMESTAMP! = CURRENT_TIMESTAMP ON UPDATE`. |
| `transfer_adjustments` | `id INT! PK AUTO`; `user_id VARCHAR(50)!`; `transfer_id INT!`; `income_id INT!`; `previous_amount DECIMAL(12,2)!`; `amount DECIMAL(12,2)!`; `total_amount DECIMAL(12,2)!`; `purpose VARCHAR(120)!`; `reason TEXT?`; `transfer_date DATE!`; `created_by VARCHAR(50)?`; `updated_by VARCHAR(50)?`; `created_at TIMESTAMP! = CURRENT_TIMESTAMP`; `updated_at TIMESTAMP! = CURRENT_TIMESTAMP ON UPDATE`. |
| `transfer_fundings` | `id INT! PK AUTO`; `user_id VARCHAR(50)!`; `transfer_id INT!`; `income_id INT!`; `previous_amount DECIMAL(12,2)!`; `amount DECIMAL(12,2)!`; `remaining_amount DECIMAL(12,2)!`; `purpose VARCHAR(120)!`; `reason TEXT?`; `transfer_date DATE!`; `created_by VARCHAR(50)?`; `updated_by VARCHAR(50)?`; `created_at TIMESTAMP! = CURRENT_TIMESTAMP`; `updated_at TIMESTAMP! = CURRENT_TIMESTAMP ON UPDATE`. |
| `transfer_returns` | `id INT! PK AUTO`; `user_id VARCHAR(50)!`; `transfer_id INT!`; `income_id INT!`; `amount DECIMAL(12,2)!`; `created_by VARCHAR(50)?`; `updated_by VARCHAR(50)?`; `created_at TIMESTAMP! = CURRENT_TIMESTAMP`; `updated_at TIMESTAMP! = CURRENT_TIMESTAMP ON UPDATE`. |
| `app_lock_settings` | `user_id VARCHAR(50)! PK`; `enabled TINYINT(1)! = 0`; `method VARCHAR(20)! = pin`; `credential_hash VARCHAR(255)?`; `lock_on_hidden TINYINT(1)! = 1`; `idle_timeout_minutes SMALLINT! = 5`; `biometric_enabled TINYINT(1)! = 0`; `webauthn_credential_id VARCHAR(512)?`; `webauthn_public_key TEXT?`; `webauthn_counter BIGINT UNSIGNED! = 0`; `webauthn_transports JSON?`; `failed_attempts INT! = 0`; `locked_until DATETIME?`; `updated_at TIMESTAMP! = CURRENT_TIMESTAMP ON UPDATE`. |
| `app_lock_challenges` | Composite `PK(user_id,purpose)`; `user_id VARCHAR(50)!`; `purpose VARCHAR(20)!`; `challenge VARCHAR(255)!`; `expires_at DATETIME!`. |
| `app_lock_sessions` | `token_hash CHAR(64)! PK`; `user_id VARCHAR(50)!`; `expires_at DATETIME!`; `created_at TIMESTAMP! = CURRENT_TIMESTAMP`. |

### Relationships and constraints

Live foreign keys: `diary_entries.user_id -> users.user_id`,
`diary_entries.category_id -> categories.id` (`ON DELETE SET NULL`);
`memories.user_id -> users.user_id`, `memories.category_id -> categories.id`
(`ON DELETE SET NULL`); and `media_files.user_id -> users.user_id`,
`media_files.memory_id -> memories.id`, `media_files.diary_id -> diary_entries.id`
(media rows cascade on parent deletion). `todo_tasks.user_id -> users.user_id`
also cascades. Several same-owner references are application-enforced rather
than foreign keys: transfer-to-income, expense-to-transfer, calendar reminder
to event, and transfer history tables. Do not trust IDs supplied by an import;
resolve related records within the authenticated owner.

`users.id` is the primary key; `user_id`, `username`, and `email` are unique.
Calendar event/reminder IDs are string primary keys. Most other business tables
use auto-increment integer IDs. Many user-owned tables have no uniqueness key
for business-level duplicate prevention.

## Import modules and source-of-truth fields

| Module | Required import fields | Optional fields / relationships | Excluded or special handling |
|---|---|---|---|
| Customers/accounts | username, email, initial password | name, phone, address fields, status | Customer role only; never export password/hash or app-lock data. |
| Categories | name | description, status, type, subcategory | Images/files not encoded in CSV/XLSX. |
| Income | title, amount, category, income date | payment method, notes, recurring | Create through income API so remaining balance is initialized. |
| Transfers | title, positive amount, category, date | payment method, notes, source income title | Resolve source income within current owner; do not assume foreign IDs match. |
| Expenses | title, positive amount, category, date, time, payment method, location | notes, recurring, transfer title, travel from/to/time | Resolve transfer within current owner; travel requires from/to. |
| To-do tasks | title | description, amount, status, priority, due date, reminder | Enum values are case-sensitive in storage. |
| Calendar events | title, category, start date | times, end date, location, description, priority, color, reminder, repeat, status | Attachment paths are not portable. |
| Calendar reminders | title, category, reminder date | time, priority, notes, event title, notification, repeat, status | Resolve related event within current owner. |
| Memories | title, memory date | description, category name, mood, tags, status, favorite, location | Upload media separately; CSV metadata must not contain filesystem paths. |
| Diary | title, content, entry date | category name, mood, tags, status, favorite/private/locked, location/time | Media files are separate; imported rich content must be sanitized. |
| Media files | File upload + parent memory/diary | Original filename and media type | Import only through authenticated upload APIs; never accept arbitrary stored paths. |

Templates should mark required/optional columns, include synthetic examples in a
separate sample sheet/file, validate every row before commit, identify duplicate
candidates, and report row-level failures. Imports are additive: never delete or
overwrite existing records. Financial and relationship rows must use existing
create APIs or equivalent transactions to preserve balance calculations.

## Existing import/export and implementation notes

CSV import/export is already present on Expenses, Categories, Income, Transfers,
To-do, Calendar, Memories, and Diary screens. Current page-level importers
generally parse and post rows directly; they do not share one preview/report
workflow, and most do not provide Excel templates. Customers, Media, and full
backup/restore have no import UI.

Analysis constraints: the live table definitions were read without reading
sample records to avoid exporting private customer data. Database setup in
`Backend/src/config/db.js` performs startup DDL and data migrations; import code
must not call or repeat that initializer. The existing public registration
handler accepts a client-supplied role, so a new admin importer must not reuse it
to create privileged roles; new account import must enforce `Customer` server
side and hash the required initial password.
