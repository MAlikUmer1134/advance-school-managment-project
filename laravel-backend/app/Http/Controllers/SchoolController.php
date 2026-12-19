<?php

namespace App\Http\Controllers;

use App\Models\School;
use Illuminate\Http\Request;

class SchoolController extends Controller
{
    private function data(Request $r): array
    {
        $d = $r->only(['schoolName', 'address', 'phone', 'email']);
        $d['email'] = strtolower((string) ($d['email'] ?? ''));
        foreach (['address', 'phone'] as $k) $d[$k] = (string) ($d[$k] ?? '');
        return $d;
    }

    public function show() { return response()->json(School::first() ?? new \stdClass()); }

    public function store(Request $request)
    {
        if (!trim((string) $request->input('schoolName'))) return response()->json(['message' => 'School name is required'], 400);
        if (School::exists()) return response()->json(['message' => 'School information already exists. Use PUT to update.'], 409);
        return response()->json(['message' => 'School information saved successfully', 'school' => School::create($this->data($request))->fresh()], 201);
    }

    public function update(Request $request)
    {
        if (!trim((string) $request->input('schoolName'))) return response()->json(['message' => 'School name is required'], 400);
        $school = School::first() ?? new School();
        $school->fill($this->data($request))->save();
        return response()->json(['message' => 'School information updated successfully', 'school' => $school->fresh()]);
    }
}
