<?php

namespace App\Http\Controllers;

use App\Models\Event;
use App\Models\Student;
use App\Models\Timetable;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class Gallery extends Controller
{
    const PUBLIC_FIELDS = ['status' => 'Published', 'audience' => 'All', 'className' => 'All Classes', 'deletionPending' => false];

    public function published()
    {
        return ['events' => Event::where(self::PUBLIC_FIELDS)->orderBy('eventDate')->get()->makeHidden('createdBy')];
    }

    public function index()
    {
        return ['events' => Event::orderByDesc('eventDate')->get(), 'photoStorageAvailable' => function_exists('imagewebp')];
    }

    private function allowed($e, $u)
    {
        if ($e->deletionPending) {
            return false;
        }
        if ($e->status === 'Published' && $e->audience === 'All' && $e->className === 'All Classes') {
            return true;
        }
        if (! $u || ! $u->allowed()) {
            return false;
        }
        if ($u->role === 'admin') {
            return true;
        }
        if ($e->status !== 'Published' || ! in_array($e->audience, ['All', ucfirst($u->role).'s'])) {
            return false;
        }
        if ($e->className === 'All Classes') {
            return true;
        }
        if ($u->role === 'teacher') {
            return Timetable::where(['teacherId' => $u->linkedTeacherId, 'className' => $e->className])->exists();
        }

        return Student::whereKey($u->childIds())->get()->contains(fn ($s) => $this->group($s)['className'] === $e->className);
    }

    private function path($name)
    {
        abort_unless(preg_match('/^[a-zA-Z0-9_-]+\.(png|jpe?g|webp|gif)$/iD', $name), 404);

        return 'events/'.$name;
    }

    public function photo(Request $r, $id, $filename)
    {
        $e = Event::findOrFail($id);
        abort_unless($this->allowed($e, $r->user('sanctum')) && collect($e->photos)->contains('filename', $filename), 404);
        $path = $this->path($filename);
        abort_unless(Storage::disk('local')->exists($path), 404);

        return Storage::disk('local')->response($path, null, ['X-Content-Type-Options' => 'nosniff', 'Cache-Control' => 'private, no-store']);
    }

    private function encode($input)
    {
        abort_unless(function_exists('imagewebp'), 503, 'GD with WebP is required.');
        $mime = $input['type'] ?? '';
        $url = $input['data'] ?? '';
        abort_unless(in_array($mime, ['image/jpeg', 'image/png', 'image/gif', 'image/webp'], true) && is_string($url) && str_starts_with($url, "data:$mime;base64,"), 422, 'Invalid image type.');
        $bytes = base64_decode(explode(',', $url, 2)[1], true);
        abort_unless($bytes && strlen($bytes) <= 2097152, 422, 'Use an image up to 2 MB.');
        $info = @getimagesizefromstring($bytes);
        abort_unless($info && $info['mime'] === $mime && max($info[0], $info[1]) <= 8192 && $info[0] * $info[1] <= 16000000, 422, 'Invalid image dimensions or format.');
        abort_if(($mime === 'image/webp' && str_contains($bytes, 'ANIM')) || ($mime === 'image/png' && str_contains($bytes, 'acTL')) || ($mime === 'image/gif' && substr_count($bytes, "\x21\xf9\x04") > 1), 422, 'Use still images only.');
        $image = @imagecreatefromstring($bytes);
        abort_unless($image, 422, 'Invalid image.');
        $scale = min(1, 2560 / max($info[0], $info[1]));
        if ($scale < 1) {
            $image = imagescale($image, max(1, (int) ($info[0] * $scale)), max(1, (int) ($info[1] * $scale)));
        }
        if (! imageistruecolor($image)) {
            imagepalettetotruecolor($image);
        }
        ob_start();
        try {
            imagewebp($image, null, 86);
            $out = ob_get_contents();
        } finally {
            ob_end_clean();
        }
        abort_unless($out, 503);

        return $out;
    }

    public function save(Request $r, $id = null)
    {
        $r->validate(['images' => 'sometimes|array|max:1', 'images.*' => 'array', 'highlights' => 'nullable|string']);
        $data = $r->only('title', 'description', 'category', 'eventDate', 'startTime', 'endTime', 'venue', 'audience', 'className', 'status');
        if ($r->has('highlights')) {
            $data['highlights'] = array_values(array_filter(array_map('trim', explode("\n", (string) $r->highlights))));
        }
        $bytes = $r->input('images') ? $this->encode($r->input('images.0')) : null;
        $uploaded = null;
        try {
            $event = DB::transaction(function () use ($r, $id, $bytes, $data, &$uploaded) {
                $e = $id ? Event::lockForUpdate()->findOrFail($id) : new Event(['createdBy' => $r->user()->_id]);
                abort_if($e->deletionPending, 409);
                $e->fill($this->data(Event::class, $data, (bool) $id));
                if ($bytes) {
                    abort_if(count($e->photos ?? []) >= 10, 422, 'Maximum ten photos per event.');
                    $uploaded = bin2hex(random_bytes(16)).'.webp';
                    abort_unless(Storage::disk('local')->put($this->path($uploaded), $bytes), 503, 'Cannot save photo.');
                    $e->photos = [...($e->photos ?? []), ['filename' => $uploaded, 'storage' => 'local']];
                }
                $e->save();
                if ($e->status === 'Published' && (! $id || $data)) {
                    $roles = $e->audience === 'All' ? ['teacher', 'student', 'parent'] : [strtolower(rtrim($e->audience, 's'))];
                    $q = User::whereIn('role', $roles)->where('isActive', true);
                    if ($e->className !== 'All Classes') {
                        $kids = Student::all()->filter(fn ($s) => $this->group($s)['className'] === $e->className)->modelKeys();
                        $teachers = Timetable::where('className', $e->className)->pluck('teacherId');
                        $q->where(fn ($sub) => $sub->whereIn('_id', $this->recipients($kids))->orWhereIn('linkedTeacherId', $teachers));
                    }
                    $this->notify($q->pluck('_id'), 'events', 'School event', $e->title, $e->_id);
                }

                return $e;
            });
        } catch (\Throwable $ex) {
            if ($uploaded && ! Event::whereJsonContains('photos', ['filename' => $uploaded])->exists()) {
                Storage::disk('local')->delete($this->path($uploaded));
            }
            throw $ex;
        }

        return response()->json(['event' => $event, 'message' => 'Event saved.'], $id ? 200 : 201);
    }

    public function remove($id, $filename = null)
    {
        DB::transaction(function () use ($id, $filename) {
            $e = Event::lockForUpdate()->findOrFail($id);
            $photos = collect($e->photos);
            $removed = $filename ? $photos->where('filename', $filename) : $photos;
            abort_if($filename && $removed->isEmpty(), 404);
            $e->pendingDeletes = [...($e->pendingDeletes ?? []), ...$removed->values()->all()];
            $e->photos = $filename ? $photos->where('filename', '!=', $filename)->values()->all() : [];
            if (! $filename) {
                $e->deletionPending = true;
                $e->status = 'Draft';
            }
            $e->save();
        });

        return $this->cleanup($id);
    }

    public function cleanup($id)
    {
        return DB::transaction(function () use ($id) {
            $event = Event::lockForUpdate()->findOrFail($id);
            foreach ($event->pendingDeletes ?? [] as $photo) {
                abort_if(($photo['storage'] ?? 'local') !== 'local' || ! Storage::disk('local')->delete($this->path($photo['filename'])), 503, 'Retry photo cleanup.');
            }
            if ($event->deletionPending) {
                $event->delete();

                return ['message' => 'Event deleted.'];
            }
            $event->update(['pendingDeletes' => []]);

            return ['event' => $event, 'message' => 'Photo cleanup complete.'];
        });
    }
}
