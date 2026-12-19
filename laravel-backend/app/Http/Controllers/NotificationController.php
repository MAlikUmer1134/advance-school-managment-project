<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Support\AccountAccess;
use App\Support\Notify;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    private static function section($item): string
    {
        if ($item['section'] ?? null) return $item['section'];
        $t = strtolower((string) ($item['title'] ?? ''));
        return str_contains($t, 'fee') ? 'fees' : (str_contains($t, 'application') ? 'applications' : 'overview');
    }

    public function notice(Request $request)
    {
        if ($request->user()->role !== 'admin') return response()->json(['message' => 'Only Admin can send school notices.'], 403);
        $title = trim((string) $request->input('title', ''));
        $message = trim((string) $request->input('message', ''));
        $audience = (string) $request->input('audience', 'All');
        $map = ['All' => ['student', 'parent', 'teacher'], 'Students' => ['student'], 'Parents' => ['parent'], 'Teachers' => ['teacher']];
        if (!$title || !$message) return response()->json(['message' => 'Notice title and message are required.'], 400);
        if (!isset($map[$audience])) return response()->json(['message' => 'Invalid notice audience.'], 400);
        $ids = User::where('isActive', true)->whereIn('role', $map[$audience])->pluck('id');
        Notify::users($ids, ['title' => $title, 'message' => $message, 'section' => 'overview', 'relatedType' => 'notice', 'actionUrl' => '/']);
        return response()->json(['message' => "Notice sent to {$ids->count()} account(s).", 'sent' => $ids->count()], 201);
    }

    public function index(Request $request)
    {
        $limit = min(100, max(1, (int) $request->query('limit') ?: 60));
        $items = AccountAccess::inbox($request->user())->orderByDesc('createdAt')->limit($limit)->get()
            ->map(fn ($n) => ['section' => self::section($n->toArray())] + $n->toArray());
        return response()->json($items->values());
    }

    public function unreadCounts(Request $request)
    {
        $unread = AccountAccess::inbox($request->user())->where('isRead', false)->get(['section', 'title']);
        $by = [];
        foreach ($unread as $n) { $s = self::section($n->toArray()); $by[$s] = ($by[$s] ?? 0) + 1; }
        return response()->json(['total' => $unread->count(), 'bySection' => (object) $by]);
    }

    public function read(Request $request, $id)
    {
        if (!ctype_digit((string) $id)) return response()->json(['message' => 'Invalid notification.'], 400);
        $item = AccountAccess::inbox($request->user())->whereKey($id)->first();
        if (!$item) return response()->json(['message' => 'Notification not found.'], 404);
        $item->update(['isRead' => true]);
        return response()->json($item);
    }

    public function readAll(Request $request)
    {
        $n = AccountAccess::inbox($request->user())->where('isRead', false)->update(['isRead' => true]);
        return response()->json(['message' => 'All notifications marked as read.', 'modifiedCount' => $n]);
    }
}
