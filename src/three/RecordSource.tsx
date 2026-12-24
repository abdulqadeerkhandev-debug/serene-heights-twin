import { useEffect } from 'react'
import { addAfterEffect, useThree } from '@react-three/fiber'
import { recordFrame, setRecordSource } from '../lib/record'

/** Hands the finished frames to the photo and video buttons. */
export function RecordSource() {
  const { gl, get } = useThree()
  useEffect(() => {
    setRecordSource({
      canvas: gl.domElement,
      render: (sharp, copy) => {
        const { scene, camera } = get()
        const usual = gl.getPixelRatio()
        if (usual < sharp) gl.setPixelRatio(sharp)
        gl.render(scene, camera)
        copy()
        if (usual < sharp) {
          gl.setPixelRatio(usual)
          gl.render(scene, camera)
        }
      },
    })
    const done = addAfterEffect(recordFrame)
    return () => {
      done()
      setRecordSource(null)
    }
  }, [gl, get])
  return null
}
