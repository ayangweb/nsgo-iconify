package main

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sort"
)

// Replace a related set of small generation inputs without truncating the old
// files. Prepare every new file before changing any existing one, and restore
// the previous files on an ordinary rename failure. This is not a transaction
// for concurrent readers/writers or a crash/power-loss recovery mechanism.
// A nil value removes an obsolete input, with the same rollback protection.
func replaceInputs(dir string, files map[string][]byte) error {
	return replaceInputsUsing(dir, files, os.Rename)
}

func replaceInputsUsing(dir string, files map[string][]byte, rename func(string, string) error) error {
	if err := os.MkdirAll(dir, 0755); err != nil {
		return err
	}
	names := make([]string, 0, len(files))
	exists := make(map[string]bool, len(files))
	for name := range files {
		if name == "." || filepath.Base(name) != name {
			return fmt.Errorf("invalid input filename %q", name)
		}
		names = append(names, name)
	}
	sort.Strings(names)
	for _, name := range names {
		path := filepath.Join(dir, name)
		entry, err := os.Lstat(path)
		if os.IsNotExist(err) {
			continue
		}
		if err != nil {
			return err
		}
		if !entry.Mode().IsRegular() {
			return fmt.Errorf("refuse non-regular input file %s", path)
		}
		exists[name] = true
	}
	stage, err := os.MkdirTemp(dir, ".iconiforge-inputs-")
	if err != nil {
		return err
	}
	preserve := false
	defer func() {
		if !preserve {
			_ = os.RemoveAll(stage)
		}
	}()
	for _, subdir := range []string{"new", "old"} {
		if err := os.Mkdir(filepath.Join(stage, subdir), 0755); err != nil {
			return err
		}
	}
	for _, name := range names {
		if data := files[name]; data != nil {
			if err := os.WriteFile(filepath.Join(stage, "new", name), data, 0644); err != nil {
				return err
			}
		}
	}
	var moved, installed []string
	rollback := func(cause error) error {
		var recovery []error
		for i := len(installed) - 1; i >= 0; i-- {
			if err := os.Remove(filepath.Join(dir, installed[i])); err != nil {
				recovery = append(recovery, err)
			}
		}
		for i := len(moved) - 1; i >= 0; i-- {
			name := moved[i]
			if err := rename(filepath.Join(stage, "old", name), filepath.Join(dir, name)); err != nil {
				recovery = append(recovery, err)
			}
		}
		if len(recovery) > 0 {
			preserve = true
			return fmt.Errorf("replace inputs: %w; restore failed: %v; recovery files preserved at %s", cause, errors.Join(recovery...), stage)
		}
		return cause
	}
	for _, name := range names {
		target := filepath.Join(dir, name)
		if exists[name] {
			if err := rename(target, filepath.Join(stage, "old", name)); err != nil {
				return rollback(err)
			}
			moved = append(moved, name)
		}
		if files[name] != nil {
			if err := rename(filepath.Join(stage, "new", name), target); err != nil {
				return rollback(err)
			}
			installed = append(installed, name)
		}
	}
	return nil
}
