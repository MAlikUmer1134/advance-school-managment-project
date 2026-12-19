<?php

namespace App\Http\Controllers;

use App\Models\SchoolClass;
use Illuminate\Http\Request;

class ClassController extends Controller
{
    private function data(Request $r): array
    {
        $d = array_intersect_key($r->all(), array_flip(['className', 'section', 'classTeacher', 'roomNumber', 'capacity']));
        foreach (['className', 'section', 'classTeacher', 'roomNumber'] as $k) if (isset($d[$k])) $d[$k] = trim((string) $d[$k]);
        return $d;
    }

    private function duplicate(array $d, $ignore = 0): bool
    {
        return SchoolClass::where('className', $d['className'])->where('section', $d['section'])->where('id', '!=', $ignore)->exists();
    }

    public function store(Request $request)
    {
        $d = $this->data($request);
        if (empty($d['className']) || empty($d['section'])) return response()->json(['message' => 'Class name and section are required.'], 400);
        if ($this->duplicate($d)) return response()->json(['message' => 'This class and section already exists.'], 400);
        return response()->json(['message' => 'Class added successfully', 'class' => SchoolClass::create($d)->fresh()], 201);
    }

    public function index() { return response()->json(SchoolClass::all()); }

    public function update(Request $request, $id)
    {
        $c = SchoolClass::find($id);
        if (!$c) return response()->json(['message' => 'Class not found'], 404);
        $d = $this->data($request) + $c->only(['className', 'section']);
        if ($this->duplicate($d, $c->id)) return response()->json(['message' => 'This class and section already exists.'], 400);
        $c->update($d);
        return response()->json(['message' => 'Class updated successfully', 'class' => $c]);
    }

    public function destroy($id)
    {
        $c = SchoolClass::find($id);
        if (!$c) return response()->json(['message' => 'Class not found'], 404);
        $c->delete();
        return response()->json(['message' => 'Class deleted successfully']);
    }
}
