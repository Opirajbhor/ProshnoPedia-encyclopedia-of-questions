import { useCallback, useEffect, useState } from "react"

import { fetchSyllabus, loadTrackQuestions } from "@/lib/data/dataset"
import { loadTopicMaterials, type LearningMaterial } from "@/lib/data/materials"
import { useApp } from "@/lib/state/app-context"
import type { ExamTrackId, Question, Syllabus } from "@/lib/types"

interface LoadState<T> {
  status: "loading" | "ready" | "error"
  data: T | null
  error: string | null
}

export function useTrackQuestions(trackId: ExamTrackId) {
  const { data } = useApp()
  const track = data?.manifest.tracks.find((entry) => entry.id === trackId)
  const version = data?.manifest.version
  const [state, setState] = useState<LoadState<Question[]>>({ status: "loading", data: null, error: null })
  const [reloadKey, setReloadKey] = useState(0)

  const reload = useCallback(() => setReloadKey((value) => value + 1), [])

  useEffect(() => {
    if (!track || !version) return
    let active = true
    setState({ status: "loading", data: null, error: null })
    loadTrackQuestions(track, version)
      .then((questions) => {
        if (active) setState({ status: "ready", data: questions, error: null })
      })
      .catch((error: unknown) => {
        if (active) {
          setState({
            status: "error",
            data: null,
            error: error instanceof Error ? error.message : "Failed to load questions",
          })
        }
      })
    return () => {
      active = false
    }
  }, [track, version, reloadKey])

  return { ...state, reload }
}

export function useSyllabus(trackId: ExamTrackId) {
  const [state, setState] = useState<LoadState<Syllabus>>({ status: "loading", data: null, error: null })

  useEffect(() => {
    let active = true
    setState({ status: "loading", data: null, error: null })
    fetchSyllabus(trackId)
      .then((syllabus) => {
        if (active) setState({ status: "ready", data: syllabus, error: null })
      })
      .catch((error: unknown) => {
        if (active) {
          setState({
            status: "error",
            data: null,
            error: error instanceof Error ? error.message : "Failed to load syllabus",
          })
        }
      })
    return () => {
      active = false
    }
  }, [trackId])

  return state
}

export function useTopicMaterials(topicKey: string | null) {
  const [state, setState] = useState<LoadState<LearningMaterial[]>>({
    status: "loading",
    data: null,
    error: null,
  })

  useEffect(() => {
    if (!topicKey) return
    let active = true
    setState({ status: "loading", data: null, error: null })
    loadTopicMaterials(topicKey)
      .then((materials) => {
        if (active) setState({ status: "ready", data: materials, error: null })
      })
      .catch((error: unknown) => {
        if (active) {
          setState({
            status: "error",
            data: null,
            error: error instanceof Error ? error.message : "Failed to load learning material",
          })
        }
      })
    return () => {
      active = false
    }
  }, [topicKey])

  return state
}
