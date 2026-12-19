<?php

namespace App\Http\Controllers;

use App\Http\Middleware\RequireAuth;
use App\Models\Event;
use App\Models\Student;
use App\Models\Timetable;
use App\Models\User;
use App\Support\EventAccess;
use App\Support\Notify;
use App\Support\PhotoStore;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class EventController extends Controller
{
    private const FIELDS = ['title', 'description', 'category', 'eventDate', 'startTime', 'endTime', 'venue', 'audience', 'className', 'status'];
    private const ENUMS = [
        'category' => ['Academic', 'Sports', 'Cultural', 'Celebration', 'Meeting', 'Trip', 'Other'],
        'audience' => ['All', 'Students', 'Parents', 'Teachers'],
        'status' => ['Draft', 'Published'],
    ];

    private function storageUnavailable()
    {
        return response()->json(['message' => 'Photo storage is unavailable. Check the storage configuration.'], 503);
    }

    public function publicIndex()
    {
        $events = Event::where(EventAccess::PUBLIC)->orderBy('eventDate')->orderByDesc('createdAt')->get()
            ->map(fn ($e) => collect($e->toArray())->except('createdBy'))->values();
        return response()->json(['events' => $events]);
    }

    public function index()
    {
        return response()->json(['events' => Event::orderByDesc('eventDate')->orderByDesc('createdAt')->get(), 'photoStorageAvailable' => PhotoStore::writable()]);
    }

    public function photo(Request $request, $id, $filename)
    {
        if (!ctype_digit((string) $id) || !($event = Event::find($id))) return response('', 404);
        $user = null;
        if ($event->deletionPending || !EventAccess::isPublic($event)) {
            // Non-public photos require a valid session (admin for pending deletions).
            $auth = app(RequireAuth::class)->handle($request, fn ($r) => response('ok'), $event->deletionPending ? 'admin' : null);
            if ($auth->getStatusCode() !== 200 || $auth->getContent() !== 'ok') return $auth;
            $user = $request->user();
        }
        if (!EventAccess::canView($event, $user)) return response('', 403);
        $photo = collect($event->photos ?? [])->firstWhere('filename', $filename);
        if (!$photo || !($image = PhotoStore::read($photo))) return response('', 404);
        return response($image['bytes'], 200, ['Content-Type' => $image['type'], 'Content-Security-Policy' => "default-src 'none'; sandbox"]);
    }

    public function store(Request $request) { return $this->save($request, null); }

    public function update(Request $request, $id) { return $this->save($request, $id); }

    private function save(Request $request, $id)
    {
        // One optional image per request, re-encoded before anything is saved.
        $bytes = null;
        $images = $request->input('images');
        if ($images !== null && !(is_array($images) && !$images)) {
            if (!PhotoStore::writable()) return $this->storageUnavailable();
            if (!is_array($images) || count($images) !== 1) return response()->json(['message' => 'Send one image per request.'], 400);
            try {
                $bytes = PhotoStore::decode($images[0]);
            } catch (\Throwable) {
                return response()->json(['message' => 'Use a valid still JPG, PNG, GIF or WEBP up to 2 MB, 16 megapixels and 8192 pixels per side.'], 400);
            }
        }
        $creating = $id === null;
        $event = $creating ? new Event(['createdBy' => $request->user()->id, 'highlights' => [], 'photos' => [], 'pendingDeletes' => []]) : Event::find($id);
        if (!$event) return response('', 404);
        if ($event->deletionPending) return response()->json(['message' => 'This event is awaiting deletion.'], 409);
        $wasPublished = $event->status === 'Published';
        $changed = false;
        foreach (self::FIELDS as $f) {
            if ($request->has($f)) { $event->$f = is_string($request->input($f)) ? trim($request->input($f)) : $request->input($f); $changed = true; }
        }
        if ($request->has('highlights')) {
            $event->highlights = array_values(array_filter(array_map('trim', explode("\n", (string) $request->input('highlights')))));
        }
        // Validation equivalent to the Mongoose schema.
        if (!$event->title || mb_strlen($event->title) > 120 || !$event->description || mb_strlen($event->description) > 3000 || !$event->venue || !$event->eventDate) {
            return response()->json(['message' => 'Invalid event data.'], 400);
        }
        foreach (self::ENUMS as $k => $allowed) {
            if ($event->$k !== null && !in_array($event->$k, $allowed, true)) return response()->json(['message' => 'Invalid event data.'], 400);
        }
        if ($bytes !== null) {
            if (count($event->photos ?? []) >= 10) return response()->json(['message' => 'Maximum 10 photos per event.'], 400);
            $uploaded = PhotoStore::save($bytes);
            $event->photos = [...($event->photos ?? []), $uploaded];
        }
        try {
            $event->save();
        } catch (\Throwable $e) {
            if (isset($uploaded)) PhotoStore::remove($uploaded);
            throw $e;
        }
        $event->refresh();
        if ($event->status === 'Published' && (!$wasPublished || $changed)) {
            try { $this->notifyAudience($event, $wasPublished ? 'School event updated' : 'New school event'); } catch (\Throwable) { logger()->warning('Event saved but notifications failed.'); }
        }
        return response()->json(['event' => $event, 'message' => $creating ? 'Event created.' : 'Event updated.'], $creating ? 201 : 200);
    }

    private function notifyAudience(Event $event, string $title): void
    {
        $roleMap = ['All' => ['student', 'parent', 'teacher'], 'Students' => ['student'], 'Parents' => ['parent'], 'Teachers' => ['teacher']];
        $roles = $roleMap[$event->audience] ?? $roleMap['All'];
        $recipients = [];
        $studentRoles = array_values(array_intersect($roles, ['student', 'parent']));
        if ($studentRoles) {
            $q = Student::query();
            if ($event->className !== 'All Classes') {
                $q->where(fn ($w) => $w->where('className', $event->className)->orWhere(fn ($x) => $x->where('className', 'like', $event->className . '-%')->where('className', 'not like', $event->className . '-%-%')));
            }
            $recipients = Notify::idsForStudents($q->pluck('id'), $studentRoles);
        }
        if (in_array('teacher', $roles, true)) {
            $q = User::where('role', 'teacher')->where('isActive', true);
            if ($event->className !== 'All Classes') $q->whereIn('linkedTeacherId', Timetable::where('className', $event->className)->distinct()->pluck('teacherId'));
            elseif (!EventAccess::isPublic($event)) $q->whereNotNull('linkedTeacherId');
            $recipients = [...$recipients, ...$q->pluck('id')];
        }
        $public = EventAccess::isPublic($event);
        Notify::users($recipients, [
            'title' => $title,
            'message' => $public ? "{$event->title} · " . $event->eventDate->format('n/j/Y') . " · {$event->venue}" : 'Check your dashboard for an event update.',
            'section' => 'events', 'relatedType' => 'event', 'relatedId' => $event->id, 'actionUrl' => $public ? '/events' : '',
        ]);
    }

    // Persist removal of the reference before touching storage; replaying a cleanup is safe.
    private function cleanup(Event $event)
    {
        try {
            foreach ($event->pendingDeletes ?? [] as $photo) PhotoStore::remove($photo);
            if ($event->deletionPending) {
                $event->delete();
                return response()->json(['message' => 'Event deleted.']);
            }
            $event->pendingDeletes = [];
            $event->save();
            return response()->json(['message' => 'Photo cleanup complete.', 'event' => $event]);
        } catch (\Throwable) {
            return response()->json(['message' => 'Hidden from viewers. Retry storage cleanup in Events.'], 202);
        }
    }

    public function retryCleanup($id)
    {
        $event = Event::find($id);
        if (!$event) return response('', 404);
        if (!$event->deletionPending && !count($event->pendingDeletes ?? [])) return response('', 409);
        return $this->cleanup($event);
    }

    public function destroyPhoto($id, $filename)
    {
        $event = Event::find($id);
        if (!$event) return response('', 404);
        $photo = collect($event->photos ?? [])->firstWhere('filename', $filename);
        if (!$photo) return response('', 404);
        if (!PhotoStore::available($photo)) return $this->storageUnavailable();
        $event->pendingDeletes = [...($event->pendingDeletes ?? []), $photo];
        $event->photos = array_values(array_filter($event->photos, fn ($p) => $p['filename'] !== $filename));
        $event->save();
        return $this->cleanup($event);
    }

    public function destroy($id)
    {
        $event = Event::find($id);
        if (!$event) return response('', 404);
        foreach ($event->photos ?? [] as $p) if (!PhotoStore::available($p)) return $this->storageUnavailable();
        DB::transaction(function () use ($event) {
            $event->pendingDeletes = [...($event->pendingDeletes ?? []), ...($event->photos ?? [])];
            $event->photos = [];
            $event->status = 'Draft';
            $event->deletionPending = true;
            $event->save();
        });
        return $this->cleanup($event);
    }
}
